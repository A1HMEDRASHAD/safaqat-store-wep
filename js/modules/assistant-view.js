/* ============================================================================
 * js/modules/assistant-view.js
 * مكوّن المساعدة «مي» وبديلها «راوي» — لأصحاب الحسابات المسجلة فقط:
 * 1) نافذة محادثة زجاجية فوق الشريط السفلي العائم (mountAssistantWidget)
 * 2) نسخة صفحة كاملة للمساعدة (render + cleanup)
 * اختيار الشخصية من إعدادات الحساب الشخصية فقط (account-hub)، لا من هنا.
 * مترابطة بالكامل مع بيانات Store الفعلية ومزودة بدوال تنظيف دقيقة
 * ========================================================================== */

import { Store, addToCart, getCartTotalCount, isVipSubscriber, ensureAllAuthors } from "../core/store.js";
import { auth, db, collection, doc, getDoc, getDocs, addDoc, query, where, serverTimestamp } from "../core/firebase-client.js";
import { refreshIcons, escapeHtml, updateSeoMeta, formatCurrency } from "../core/ui.js";
import {
  getSavedPersona,
  savePersona,
  getPersonaMeta,
  buildAvatarHtml
} from "./assistant-avatars.js";

const QUICK_SUGGESTIONS = [
  { label: "رشّح لي كتاباً", prompt: "رشّح لي كتاباً مميزاً من المتجر", icon: "sparkles" },
  { label: "باقات الاشتراك", prompt: "كيف أشترك في تطبيق ص؟", icon: "crown" },
  { label: "العروض والباكجات", prompt: "ما هي العروض والباكجات المتاحة؟", icon: "gift" },
  { label: "سلة المشتريات", prompt: "اعرض لي حالة سلتي", icon: "shopping-bag" }
];

/* حالة مشتركة بين الفقاعة العائمة وصفحة المساعدة الكاملة */
const AssistantState = {
  persona: getSavedPersona(), // "mai" | "rawi"
  visualState: "idle",        // "idle" | "welcome" | "thinking" | "typing"
  widgetOpen: false,
  messages: [],
  busy: false,
  userMsgCount: 0,
  longChatNoted: false,
  pending: null,
  consentUid: null,
  consentGranted: false
};

const activeTimers = new Set();
const listeners = new Set();

let widgetController = null;
let pageController = null;

/* المساعد لأصحاب الحسابات المسجلة فقط — auth.currentUser يغطي لحظة ما قبل مزامنة Store */
function isRegisteredUser() {
  return Boolean(Store.user?.uid || auth?.currentUser?.uid);
}

function requireRegistered(ctx) {
  if (isRegisteredUser()) return true;
  AssistantState.widgetOpen = false;
  notifyViews();
  (ctx?.promptLogin || lastCtx.promptLogin)?.("المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أو أنشئ حسابك عشان تتحدث مع مي أو راوي وتستفيد من مساعدتك الشخصية.");
  return false;
}

function trackTimer(fn, ms) {
  const id = setTimeout(() => {
    activeTimers.delete(id);
    fn();
  }, ms);
  activeTimers.add(id);
  return id;
}

function clearAllAssistantTimers() {
  activeTimers.forEach((id) => clearTimeout(id));
  activeTimers.clear();
}

function notifyViews() {
  listeners.forEach((fn) => {
    try { fn(); } catch (_) {}
  });
}

function ensureInitialGreeting() {
  if (AssistantState.messages.length > 0) return;
  const meta = getPersonaMeta(AssistantState.persona);
  AssistantState.messages.push({
    id: `m_${Date.now()}`,
    role: "assistant",
    text: meta.shortGreeting,
    links: [
      { label: "تصفح المكتبة", route: "catalog", icon: "book-open" },
      { label: "باقات تطبيق ص", route: "subscriptions", icon: "crown" }
    ]
  });
}

function setVisualState(nextState, autoReturnMs = 0) {
  AssistantState.visualState = nextState;
  notifyViews();
  if (autoReturnMs > 0) {
    trackTimer(() => {
      if (!AssistantState.busy && AssistantState.visualState === nextState) {
        AssistantState.visualState = "idle";
        notifyViews();
      }
    }, autoReturnMs);
  }
}

function switchPersona(nextPersona, { dispatch = true } = {}) {
  const safe = savePersona(nextPersona);
  if (AssistantState.persona === safe) return;
  AssistantState.persona = safe;
  const meta = getPersonaMeta(safe);

  // تحديث رسالة الترحيب الأولى إن كانت المحادثة لم تبدأ بعد، أو إضافة تحية لطيفة
  if (AssistantState.messages.length <= 1) {
    AssistantState.messages = [
      {
        id: `m_${Date.now()}`,
        role: "assistant",
        text: meta.shortGreeting,
        links: [
          { label: "تصفح المكتبة", route: "catalog", icon: "book-open" },
          { label: "باقات تطبيق ص", route: "subscriptions", icon: "crown" }
        ]
      }
    ];
  } else {
    AssistantState.messages.push({
      id: `m_${Date.now()}`,
      role: "assistant",
      text: safe === "mai"
        ? "مرحباً، معك مي الآن! يسعدني مواصلة مساعدتك من حيث توقفت."
        : "أهلاً بك، معك راوي الآن! جاهز نكمل رحلتنا بين الكتب.",
      links: []
    });
  }

  setVisualState("welcome", 2600);
  if (dispatch) {
    try { window.dispatchEvent(new CustomEvent("safaqat:assistant-persona", { detail: { persona: safe } })); } catch (_) {}
  }
}

/* اختيار الشخصية يأتي من إعدادات الحساب الشخصية فقط — نلتقطه هنا لتحديث المحادثة والدوك */
if (typeof window !== "undefined") {
  window.addEventListener("safaqat:assistant-persona", (e) => {
    const next = e?.detail?.persona;
    if (next && next !== AssistantState.persona) switchPersona(next, { dispatch: false });
  });
}

/* ============================================================================
 * محرك تنفيذي متغلغل داخل الموقع: أفعال حتمية محلياً أولاً عبر ctx.navigate
 * الحقيقي (تنقل داخلي فوري بلا location.href)، وإضافة للسلة عبر addToCart
 * الحقيقية، وقراءة طلبات/اشتراك المستخدم المسجل فقط. أول تنفيذ بإذن صريح
 * مسجل (Firestore users/{uid}/assistant_consents + assistant_audit، و
 * localStorage للضيف)، وكل إجراء حساس بتأكيد نعم/لا ويُسجل assistant_actions.
 * الأسئلة العامة: نموذج الجسر POST /ai/chat، وعند 501/فشل بديل محلي ذكي.
 * ========================================================================== */
const API_BASE = "https://api.safaqatkitabiya.com";
const CONSENT_KEY = "safaqat_assistant_consent_v1";
const GUEST_ACTIONS_KEY = "safaqat_assistant_guest_actions_v1";
let lastCtx = {};
let lastPicks = [];

function normalizeAr(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ـ/g, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .trim();
}

function pushAssistant(text, links = [], actions = []) {
  AssistantState.messages.push({ id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, role: "assistant", text, links, actions });
  notifyViews();
}

function bookHay(b) {
  return normalizeAr(`${b.title || ""} ${b.authorName || ""} ${b.category || ""} ${b.branchName || ""} ${(b.tags || []).join(" ")} ${b.description || ""}`);
}

function findBookInText(text) {
  const q = normalizeAr(text);
  let best = null, bestScore = 0;
  for (const b of Store.books) {
    const title = normalizeAr(b.title);
    if (!title) continue;
    let score = 0;
    if (q.includes(title)) score = 100 + title.length;
    else {
      const toks = title.split(/\s+/).filter((w) => w.length >= 3);
      const hits = toks.filter((t) => q.includes(t)).length;
      if (toks.length && hits === toks.length) score = 60 + hits * 5;
      else if (hits >= 2) score = hits * 10;
    }
    if (score > bestScore) { bestScore = score; best = b; }
  }
  return bestScore >= 20 ? best : null;
}

async function findAuthorInText(text) {
  const q = normalizeAr(text);
  let pool = Store.authors;
  const matchIn = (list) => list.find((a) => {
    const name = normalizeAr(a.name);
    return name && (q.includes(name) || name.split(/\s+/).filter((w) => w.length >= 3).every((t) => q.includes(t)));
  });
  let found = matchIn(pool);
  if (!found) {
    await ensureAllAuthors().catch(() => {});
    found = matchIn(Store.authors);
  }
  return found || null;
}

function pickBooks(filterFn, limit = 3) {
  const pool = Store.books.filter(filterFn);
  const sorted = [...pool].sort((a, b) => Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0));
  lastPicks = sorted.slice(0, limit);
  return lastPicks;
}

function picksReply(intro, picks) {
  const currency = Store.settings.currency || "ر.س";
  const lines = picks.map((b) => `• ${b.title}${b.authorName ? ` — ${b.authorName}` : ""}${b.paperPrice ? ` (${formatCurrency(b.paperPrice, currency)})` : ""}`).join("\n");
  return {
    text: `${intro}\n${lines}`,
    links: picks.map((b) => ({ label: `افتح «${b.title}»`, route: `book/${b.id}`, icon: "book-open" })),
    actions: picks.map((b) => ({ label: `أضف «${b.title}» للسلة`, kind: "add-cart", bookId: b.id, icon: "shopping-bag" }))
  };
}

/* ---------- التسجيل: إذن + تدقيق + إجراءات ---------- */
async function recordAudit(type, data = {}) {
  try {
    await addDoc(collection(db, "assistant_audit"), {
      type, uid: Store.user?.uid || "guest", persona: AssistantState.persona,
      ...data, at: serverTimestamp()
    });
  } catch (_) {}
}

async function recordAction(action, result) {
  const entry = { action: action.type, route: action.route || null, bookId: action.bookId || null, title: action.title || null, result, consent: true };
  if (Store.user) {
    try {
      await addDoc(collection(db, "users", Store.user.uid, "assistant_actions"), { ...entry, persona: AssistantState.persona, at: serverTimestamp() });
    } catch (_) {}
  } else {
    try {
      const log = JSON.parse(localStorage.getItem(GUEST_ACTIONS_KEY) || "[]");
      log.push({ ...entry, at: new Date().toISOString() });
      localStorage.setItem(GUEST_ACTIONS_KEY, JSON.stringify(log.slice(-50)));
    } catch (_) {}
  }
  recordAudit("action", entry);
}

async function writeConsentRecord(granted) {
  try { if (granted) localStorage.setItem(CONSENT_KEY, new Date().toISOString()); } catch (_) {}
  if (Store.user) {
    try {
      await addDoc(collection(db, "users", Store.user.uid, "assistant_consents"), {
        granted, scope: "تنفيذ داخل الموقع بطلب المستخدم وموافقة كل إجراء حساس",
        persona: AssistantState.persona, at: serverTimestamp()
      });
      AssistantState.consentUid = Store.user.uid;
    } catch (_) {}
  }
  recordAudit("consent", { granted });
}

async function hasConsent() {
  let local = false;
  try { local = Boolean(localStorage.getItem(CONSENT_KEY)); } catch (_) {}
  if (local) {
    if (Store.user && AssistantState.consentUid !== Store.user.uid) writeConsentRecord(true);
    return true;
  }
  if (Store.user) {
    if (AssistantState.consentUid === Store.user.uid && AssistantState.consentGranted) return true;
    try {
      const snap = await getDocs(collection(db, "users", Store.user.uid, "assistant_consents"));
      const granted = snap.docs.some((d) => d.data()?.granted === true);
      if (granted) {
        AssistantState.consentUid = Store.user.uid;
        AssistantState.consentGranted = true;
        try { localStorage.setItem(CONSENT_KEY, new Date().toISOString()); } catch (_) {}
        return true;
      }
    } catch (_) {}
  }
  return false;
}

/* ---------- بوابة الإذن والتأكيد ---------- */
async function requestAction(action, ctx, { confirm = false, confirmText = "" } = {}) {
  if (!(await hasConsent())) {
    AssistantState.pending = { action, stage: "consent", confirm, confirmText };
    pushAssistant(
      "قبل أول تنفيذ أحتاج إذنك الصريح: سأنفّذ داخل الموقع فقط ما تطلبه أنت، وكل إجراء حساس (مثل الإضافة للسلة أو عرض بياناتك) بتأكيد منك أولاً، وبياناتك لك وحدك ولا أصل لأي بيانات حساسة. سيُسجَّل إذنك في سجلاتنا" + (Store.user ? " وفي سجل حسابك." : " على هذا الجهاز."),
      [],
      [
        { label: "موافق، نفّذ", kind: "consent-yes", icon: "check" },
        { label: "لا أوافق", kind: "consent-no", icon: "x" }
      ]
    );
    return;
  }
  if (confirm) {
    AssistantState.pending = { action, stage: "confirm" };
    pushAssistant(confirmText || "أنفّذ هذا الإجراء الآن؟", [], [
      { label: "نعم، نفّذ", kind: "confirm-yes", icon: "check" },
      { label: "لا", kind: "confirm-no", icon: "x" }
    ]);
    return;
  }
  await executeAction(action, ctx);
}

async function resolvePending(approved, ctx) {
  const pending = AssistantState.pending;
  AssistantState.pending = null;
  if (!pending) return;
  if (!approved) {
    if (pending.stage === "consent") writeConsentRecord(false);
    recordAction(pending.action, "declined");
    pushAssistant("تمام، لن أنفّذ شيئاً. أنا هنا متى احتجتني.");
    return;
  }
  if (pending.stage === "consent") {
    await writeConsentRecord(true);
    AssistantState.consentGranted = true;
    pushAssistant("شكراً لثقتك، سجّلت إذنك. أنفّذ طلبك الآن.");
    if (pending.confirm) {
      AssistantState.pending = { action: pending.action, stage: "confirm" };
      pushAssistant(pending.confirmText || "أنفّذ هذا الإجراء الآن؟", [], [
        { label: "نعم، نفّذ", kind: "confirm-yes", icon: "check" },
        { label: "لا", kind: "confirm-no", icon: "x" }
      ]);
      return;
    }
  }
  await executeAction(pending.action, ctx);
}

/* ---------- التنفيذ الفعلي ---------- */
const ORDER_STATUS_AR = {
  new: "جديد", pending: "قيد المراجعة", confirmed: "مؤكد", processing: "قيد التجهيز",
  shipped: "تم الشحن", delivered: "تم التوصيل", completed: "مكتمل", cancelled: "ملغي", canceled: "ملغي"
};

function fmtDate(v) {
  if (!v) return "";
  const d = v?.seconds ? new Date(v.seconds * 1000) : new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
}

async function executeAction(action, ctx) {
  const navigate = ctx?.navigate || lastCtx.navigate;
  try {
    if (action.type === "navigate") {
      AssistantState.widgetOpen = false;
      notifyViews();
      recordAction(action, "done");
      navigate?.(action.route);
      return;
    }
    if (action.type === "add_cart") {
      const book = Store.books.find((b) => b.id === action.bookId);
      if (!book) { pushAssistant("لم أجد هذا الكتاب في المتجر حالياً."); return; }
      const res = await addToCart({
        id: book.id, type: "book", title: book.title,
        unitPrice: book.paperPrice || 0, image: book.coverUrl || "",
        qty: 1, paperStock: book.paperStock
      });
      if (res?.added) {
        recordAction(action, "done");
        pushAssistant(`تمت إضافة «${book.title}» إلى سلتك (${getCartTotalCount()} منتج).`,
          [{ label: "افتح السلة", route: "account/cart", icon: "shopping-bag" },
           { label: "كمّل تصفح المكتبة", route: "catalog", icon: "book-open" }]);
      } else {
        recordAction(action, "failed");
        pushAssistant(`تعذّرت إضافة «${book.title}» — قد يكون غير متاح للشراء الورقي حالياً.`,
          [{ label: `افتح صفحة «${book.title}»`, route: `book/${book.id}`, icon: "book-open" }]);
      }
      return;
    }
    if (action.type === "orders") {
      if (!Store.user) { pushAssistant("سجّل دخولك أولاً لأعرض طلباتك وفواتيرك من حسابك.", [], [{ label: "تسجيل الدخول", kind: "login", icon: "log-in" }]); return; }
      const snap = await getDocs(query(collection(db, "orders"), where("userId", "==", Store.user.uid)));
      const orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      recordAction(action, "done");
      if (!orders.length) {
        pushAssistant("لا طلبات في حسابك بعد. نبدأ من المكتبة؟", [{ label: "تصفح المكتبة", route: "catalog", icon: "book-open" }]);
        return;
      }
      const currency = Store.settings.currency || "ر.س";
      const lines = orders.slice(0, 8).map((o) => {
        const code = String(o.orderNumber || o.id.slice(0, 12)).replace(/^#/, "");
        const total = o.total ?? o.grandTotal ?? o.totalAmount;
        return `• فاتورة ${code} — ${ORDER_STATUS_AR[o.status] || o.status || "جديد"}${total != null ? ` — ${formatCurrency(total, currency)}` : ""}${o.createdAt ? ` — ${fmtDate(o.createdAt)}` : ""}`;
      }).join("\n");
      pushAssistant(`طلباتك وفواتيرك (${orders.length}):\n${lines}`,
        [{ label: "افتح طلباتي كاملة", route: "account/orders", icon: "receipt" }]);
      return;
    }
    if (action.type === "subscription") {
      if (!Store.user) { pushAssistant("سجّل دخولك أولاً لأتحقق من اشتراكك.", [], [{ label: "تسجيل الدخول", kind: "login", icon: "log-in" }]); return; }
      let sub = Store.subscription;
      if (!sub && Store.user.email) {
        const snap = await getDoc(doc(db, "subscriptions", Store.user.email.toLowerCase())).catch(() => null);
        if (snap?.exists()) sub = snap.data();
      }
      recordAction(action, "done");
      if (!sub) {
        pushAssistant("لا اشتراك نشط في حسابك حالياً. هذه باقات تطبيق القراءة:",
          [{ label: "باقات الاشتراك", route: "subscriptions", icon: "crown" }]);
        return;
      }
      const plan = sub.planName || sub.packageName || sub.plan || "باقة تطبيق القراءة";
      const expiry = sub.expiresAt || sub.endDate || sub.expiryDate;
      pushAssistant(`اشتراكك: ${plan} — الحالة: ${sub.status === "active" ? "نشط" : (sub.status || "نشط")}${expiry ? ` — ينتهي في ${fmtDate(expiry)}` : ""}.`,
        [{ label: "إدارة اشتراكي", route: "subscriptions", icon: "crown" },
         { label: "حسابي", route: "account", icon: "user-round" }]);
      return;
    }
    if (action.type === "cart_status") {
      recordAction(action, "done");
      const count = getCartTotalCount();
      if (!count) {
        pushAssistant("سلتك فارغة حالياً. أرشّح لك شيئاً؟", [{ label: "تصفح المكتبة", route: "catalog", icon: "book-open" }]);
        return;
      }
      const lines = Store.cart.map((i) => `• ${i.title || "منتج"} × ${i.qty || 1}`).join("\n");
      pushAssistant(`في سلتك (${count}) منتج:\n${lines}`,
        [{ label: "افتح السلة", route: "account/cart", icon: "shopping-bag" }]);
      return;
    }
  } catch (_) {
    recordAction(action, "failed");
    pushAssistant("تعذّر تنفيذ الطلب لحظياً، جرّب مرة أخرى أو افتح القسم مباشرة.",
      [{ label: "حسابي", route: "account", icon: "user-round" }]);
  }
}

async function handleActionButton(kind, bookId, ctx) {
  if (kind === "consent-yes" || kind === "confirm-yes") return resolvePending(true, ctx);
  if (kind === "consent-no" || kind === "confirm-no") return resolvePending(false, ctx);
  if (kind === "login") { (ctx?.promptLogin || lastCtx.promptLogin)?.("سجّل دخولك عشان أعرض لك بيانات حسابك بأمان."); return; }
  if (kind === "add-cart") {
    const book = Store.books.find((b) => b.id === bookId);
    if (!book) return;
    return requestAction(
      { type: "add_cart", bookId: book.id, title: book.title },
      ctx,
      { confirm: true, confirmText: `أضيف «${book.title}» إلى سلتك الآن؟` }
    );
  }
}

function bindAssistantActions(root, ctx) {
  root.querySelectorAll("[data-sa-route]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const route = btn.getAttribute("data-sa-route");
      AssistantState.widgetOpen = false;
      notifyViews();
      recordAction({ type: "navigate", route }, "done");
      if (route) ctx.navigate?.(route);
    });
  });
  root.querySelectorAll("[data-sa-action]").forEach((btn) => {
    btn.addEventListener("click", () => handleActionButton(btn.getAttribute("data-sa-action"), btn.getAttribute("data-sa-book"), ctx));
  });
  root.querySelectorAll("[data-sa-prompt]").forEach((btn) => {
    btn.addEventListener("click", () => handleUserMessage(btn.getAttribute("data-sa-prompt"), ctx));
  });
}

/* ---------- فهم الطلب الحتمي ---------- */
const MOOD_TERMS = [
  [/حزين|حزن|بكاء|مؤثر|وجداني/, ["دراما", "حزن", "وجداني", "رواية"]],
  [/رومانسي|حب|عشق/, ["رومانسي", "حب", "عشق"]],
  [/تشويق|اثاره|غموض|جريمه|بوليسي/, ["تشويق", "غموض", "إثارة", "جريمة"]],
  [/رعب|خوف|مرعب/, ["رعب", "خوف"]],
  [/تاريخ|تاريخي|حضاره/, ["تاريخ", "تاريخي", "حضارة"]],
  [/ديني|اسلامي|روحاني|ايماني/, ["ديني", "إسلامي", "روحاني"]],
  [/اطفال|طفل|صغار/, ["أطفال", "طفل"]],
  [/تطوير|نجاح|عادات|تحفيز|ذات/, ["تطوير ذات", "نجاح", "عادات", "تحفيز"]],
  [/شعر|ديوان|قصائد/, ["شعر", "ديوان", "قصائد"]],
  [/خيال|فانتازيا|سحر/, ["خيال", "فانتازيا", "سحر"]],
  [/سعيد|فرح|خفيف|ضحك|كوميدي/, ["كوميدي", "خفيف", "فكاهة"]]
];

async function tryDeterministic(text, ctx) {
  const q = normalizeAr(text);

  if (AssistantState.pending && /^(نعم|ايوه|ايوا|تمام|اوافق|موافق|نفذ|اكيد|yes|ok)$/.test(q)) { await resolvePending(true, ctx); return true; }
  if (AssistantState.pending && /^(لا|لاء|الغي|إلغاء|بلاش|no)$/.test(q)) { await resolvePending(false, ctx); return true; }

  // إضافة للسلة
  if (/(اضف|ضيف|حط|ضع|زود)/.test(q) && /(سله|سلتي)/.test(q) || /للسله|الى السله|في السله/.test(q) && /(اضف|ضيف|حط|ضع)/.test(q)) {
    const book = findBookInText(text) || lastPicks[0] || null;
    if (!book) {
      const picks = pickBooks(() => true);
      const r = picksReply("أي كتاب أضيفه لك؟ هذه مختارات، أو اكتب اسم الكتاب:", picks);
      pushAssistant(r.text, r.links, r.actions);
      return true;
    }
    await requestAction({ type: "add_cart", bookId: book.id, title: book.title }, ctx,
      { confirm: true, confirmText: `أضيف «${book.title}» إلى سلتك الآن؟` });
    return true;
  }

  // بيانات المستخدم
  if (/طلباتي|فواتيري|فاتورتي|حاله طلبي|طلبات|فواتير/.test(q) && /(طلباتي|فواتيري|فاتورتي|حال|اعرض|شوف|وريني|اين|فين)/.test(q)) {
    await requestAction({ type: "orders" }, ctx, { confirm: true, confirmText: "أعرض لك طلباتك وفواتيرك من حسابك الآن؟" });
    return true;
  }
  if (/اشتراكي|باقتي|حاله اشتراك/.test(q)) {
    await requestAction({ type: "subscription" }, ctx, { confirm: true, confirmText: "أتحقق من حالة اشتراكك في حسابك الآن؟" });
    return true;
  }
  if (/سلتي|حاله سله|ايش في السله|في سلتي/.test(q)) {
    await requestAction({ type: "cart_status" }, ctx, { confirm: false });
    return true;
  }

  // تنقل صريح داخل الموقع
  const navVerb = /(وديني|خذني|افتح|روح|انتقل|وصلني|ادخل|ودي|اروح|نروح)/.test(q);
  if (navVerb) {
    const book = findBookInText(text);
    if (book && /(كتاب|روايه|صفحه)/.test(q) || book && normalizeAr(book.title).length >= 4 && q.includes(normalizeAr(book.title))) {
      await requestAction({ type: "navigate", route: `book/${book.id}`, title: book.title }, ctx);
      return true;
    }
    if (/(مؤلف|كاتب)/.test(q)) {
      const author = await findAuthorInText(text);
      if (author) { await requestAction({ type: "navigate", route: `author/${author.id}`, title: author.name }, ctx); return true; }
    }
    const targets = [
      [/(مكتبه|الكتب|كتالوج|الاصدارات)/, "catalog", "المكتبة"],
      [/(اشتراك|باقات|باقه)/, "subscriptions", "الاشتراكات"],
      [/(طلبات|فواتير)/, "account/orders", "طلباتك"],
      [/(سله)/, "account/cart", "السلة"],
      [/(حسابي|حساب|ملفي)/, "account", "حسابك"],
      [/(مؤلفين|كتاب الدار|الكتّاب|الكتاب)/, "authors", "المؤلفون"],
      [/(عروض|باكجات|خصومات)/, "offers", "العروض والباكجات"],
      [/(فعاليات|معارض)/, "events", "الفعاليات"],
      [/(توزيع|فروع|نقاط)/, "distribution", "نقاط التوزيع"],
      [/(رئيسيه|البدايه|الرئيسي)/, "home", "الرئيسية"],
      [/(مساعده|صفحه كامله)/, "assistant", "صفحة المساعدة"]
    ];
    for (const [re, route] of targets) {
      if (re.test(q)) { await requestAction({ type: "navigate", route }, ctx); return true; }
    }
  }

  // سعر كتاب بالاسم
  if (/(سعر|بكم|ثمن)/.test(q)) {
    const book = findBookInText(text);
    if (book) {
      const currency = Store.settings.currency || "ر.س";
      pushAssistant(`«${book.title}»${book.authorName ? ` لـ ${book.authorName}` : ""}${book.paperPrice ? ` سعره الورقي ${formatCurrency(book.paperPrice, currency)}` : " — تحقق من سعره في صفحته"}.`,
        [{ label: `افتح «${book.title}»`, route: `book/${book.id}`, icon: "book-open" }],
        [{ label: `أضف «${book.title}» للسلة`, kind: "add-cart", bookId: book.id, icon: "shopping-bag" }]);
      return true;
    }
  }

  // ترشيح بمزاج / فئة / فرع
  const mood = MOOD_TERMS.find(([re]) => re.test(q));
  const categoryNames = [...new Set([
    ...Store.categories.map((c) => c.name).filter(Boolean),
    ...Store.books.flatMap((b) => [b.category, b.branchName]).filter(Boolean)
  ])];
  const matchedCategory = categoryNames.find((name) => q.includes(normalizeAr(name)));
  if (mood || matchedCategory || /(رشح|اقترح|انصحني|ابغى كتاب|عايز كتاب|ابي كتاب|كتاب جديد|افضل كتاب)/.test(q)) {
    let picks = [];
    if (matchedCategory) picks = pickBooks((b) => normalizeAr(b.category) === normalizeAr(matchedCategory) || normalizeAr(b.branchName) === normalizeAr(matchedCategory));
    if (!picks.length && mood) {
      const terms = mood[1].map(normalizeAr);
      picks = pickBooks((b) => terms.some((t) => bookHay(b).includes(t)));
    }
    if (!picks.length) picks = pickBooks(() => true);
    if (picks.length) {
      const r = picksReply(matchedCategory ? `من رف «${matchedCategory}» اخترت لك:` : "رشّحت لك من رفوف الدار:", picks);
      pushAssistant(r.text, r.links, r.actions);
      return true;
    }
  }

  // بحث كتاب/مؤلف بالاسم
  if (/(ابحث|دور|في كتاب|عندكم|هل يوجد|موجود)/.test(q)) {
    const book = findBookInText(text);
    if (book) {
      lastPicks = [book];
      pushAssistant(`نعم، وجدت «${book.title}»${book.authorName ? ` لـ ${book.authorName}` : ""}.`,
        [{ label: `افتح «${book.title}»`, route: `book/${book.id}`, icon: "book-open" }],
        [{ label: `أضف «${book.title}» للسلة`, kind: "add-cart", bookId: book.id, icon: "shopping-bag" }]);
      return true;
    }
    const author = await findAuthorInText(text);
    if (author) {
      pushAssistant(`نعم، ${author.name} من مؤلفي الدار.`,
        [{ label: `صفحة ${author.name}`, route: `author/${author.id}`, icon: "feather" }]);
      return true;
    }
  }
  return false;
}

/* ---------- نموذج الجسر + بديل محلي ---------- */
async function askAiModel(text) {
  const categories = [...new Set(Store.books.flatMap((b) => [b.category, b.branchName]).filter(Boolean))].slice(0, 40);
  const catalogTitles = Store.books.slice(0, 80).map((b) => b.title).filter(Boolean);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(`${API_BASE}/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, context: ("الشخصية: " + AssistantState.persona + "\nالفئات: " + categories.join("، ") + "\nعناوين من كتالوج الدار: " + catalogTitles.join("، ")).slice(0, 3500) }),
      signal: controller.signal
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const reply = data?.reply || data?.text || data?.message;
    return typeof reply === "string" && reply.trim() ? reply.trim() : null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function buildSmartStoreReply(userText) {
  const q = normalizeAr(userText);
  const appName = Store.labels.appName || "ص";
  const isMai = AssistantState.persona === "mai";

  const book = findBookInText(userText);
  if (book) {
    lastPicks = [book];
    return {
      text: `وجدت «${book.title}»${book.authorName ? ` لـ ${book.authorName}` : ""} في المتجر. أفتحه لك أو أضيفه لسلتك؟`,
      links: [{ label: `افتح «${book.title}»`, route: `book/${book.id}`, icon: "book-open" }],
      actions: [{ label: `أضف «${book.title}» للسلة`, kind: "add-cart", bookId: book.id, icon: "shopping-bag" }]
    };
  }
  if (/اشتراك|باقه|باقات|تطبيق|صاد|vip/.test(q)) {
    return {
      text: isVipSubscriber()
        ? `اشتراكك في تطبيق «${appName}» مفعّل. قل «اشتراكي» وأعرض تفاصيله، أو «وديني للاشتراكات» وأنقلك فوراً.`
        : `تطبيق «${appName}» للقراءة الرقمية باشتراك من المتجر. قل «وديني للاشتراكات» وأنقلك للباقات فوراً.`,
      links: [{ label: `باقات تطبيق ${appName}`, route: "subscriptions", icon: "crown" }]
    };
  }
  if (/عرض|عروض|باكج|خصم|كوبون/.test(q)) {
    return { text: "قل «وديني للعروض» وأنقلك فوراً، أو افتحها من هنا:", links: [{ label: "العروض والباكجات", route: "offers", icon: "gift" }] };
  }
  if (/توصيل|شحن|دفع|فاتوره/.test(q)) {
    return {
      text: "تتابع طلباتك وفواتيرك من حسابك لحظة بلحظة. قل «طلباتي» وأعرضها لك هنا بعد تأكيدك.",
      links: [{ label: "طلباتي", route: "account/orders", icon: "receipt" }, { label: "حسابي", route: "account", icon: "user-round" }]
    };
  }
  if (/سلام|مرحبا|اهلا|هلا/.test(q)) {
    return {
      text: isMai
        ? "أهلاً بك! قل «وديني للمكتبة» أو «رشّح لي كتاباً» أو «طلباتي» وسأنفّذ فوراً."
        : "حيّاك الله! جرّب: «وديني للمكتبة»، «أضف كتاباً لسلتي»، «اشتراكي».",
      links: [{ label: "تصفح المكتبة", route: "catalog", icon: "book-open" }]
    };
  }
  const picks = pickBooks(() => true);
  if (picks.length && /(كتاب|روايه|قراءه|اقرا)/.test(q)) {
    return picksReply("من رفوف الدار الآن:", picks);
  }
  return {
    text: isMai
      ? "أقدر أنقلك فوراً لأي قسم، أرشّح كتباً بذوقك، أضيف لسلتك، وأعرض طلباتك واشتراكك. جرّب: «وديني للمكتبة» أو اكتب اسم كتاب."
      : "جرّب أن تقول: «وديني للمكتبة»، «رشّح لي رواية تشويق»، «طلباتي»، أو اكتب اسم كتاب أو مؤلف.",
    links: [
      { label: "تصفح الكتب", route: "catalog", icon: "book-open" },
      { label: "باقات تطبيق ص", route: "subscriptions", icon: "crown" }
    ]
  };
}

async function handleUserMessage(rawText, ctx) {
  const text = String(rawText || "").trim();
  if (!text || AssistantState.busy) return;
  if (!requireRegistered(ctx)) return;
  lastCtx = ctx || lastCtx;
  AssistantState.busy = true;
  AssistantState.userMsgCount = (AssistantState.userMsgCount || 0) + 1;
  AssistantState.messages.push({ id: `u_${Date.now()}`, role: "user", text, links: [], actions: [] });
  AssistantState.visualState = "thinking";
  notifyViews();
  try {
    await new Promise((res) => trackTimer(res, 350));
    AssistantState.visualState = "typing";
    notifyViews();
    const handled = await tryDeterministic(text, ctx);
    if (!handled) {
      const aiReply = await askAiModel(text);
      if (aiReply) pushAssistant(aiReply, [{ label: "تصفح المكتبة", route: "catalog", icon: "book-open" }]);
      else {
        const reply = buildSmartStoreReply(text);
        pushAssistant(reply.text, reply.links || [], reply.actions || []);
      }
    }
    if (AssistantState.userMsgCount === 8 && !AssistantState.longChatNoted) {
      AssistantState.longChatNoted = true;
      pushAssistant("ملحوظة لطيفة: أنا هنا لمساعدتك في المتجر — ترشيح كتاب، تنقّل، سلة، طلبات واشتراك — أكثر من محادثة طويلة، لكن تفضّل اسأل ما تحتاجه وسأكمل معك.");
    }
    AssistantState.busy = false;
    setVisualState("welcome", 2200);
  } catch (_) {
    AssistantState.busy = false;
    pushAssistant("تعذّر معالجة الطلب لحظياً، جرّب مجدداً أو تصفح الأقسام مباشرة.",
      [{ label: "تصفح المكتبة", route: "catalog", icon: "book-open" }]);
    setVisualState("idle");
  }
}


/* ============================================================================
 * مساعد رسم المحادثة المشترك بين الفقاعة العائمة والصفحة الكاملة
 * ========================================================================== */
function renderMessagesHtml() {
  const meta = getPersonaMeta(AssistantState.persona);
  const stateInfo = meta.states[AssistantState.visualState] || meta.states.idle;

  const listHtml = AssistantState.messages.map((m) => `
    <div class="sa-msg-row ${m.role}">
      <div class="sa-bubble">${escapeHtml(m.text)}</div>
      ${Array.isArray(m.links) && m.links.length > 0 ? `
        <div class="sa-msg-links">
          ${m.links.map((lk) => `
            <button type="button" class="sa-msg-link-chip" data-sa-route="${escapeHtml(lk.route)}">
              <i data-lucide="${escapeHtml(lk.icon || "arrow-left")}"></i>
              <span>${escapeHtml(lk.label)}</span>
            </button>
          `).join("")}
        </div>
      ` : ""}
      ${Array.isArray(m.actions) && m.actions.length > 0 ? `
        <div class="sa-msg-links">
          ${m.actions.map((ac) => `
            <button type="button" class="sa-msg-link-chip" data-sa-action="${escapeHtml(ac.kind)}" data-sa-book="${escapeHtml(ac.bookId || "")}">
              <i data-lucide="${escapeHtml(ac.icon || "check")}"></i>
              <span>${escapeHtml(ac.label)}</span>
            </button>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `).join("");

  const busyHtml = AssistantState.busy
    ? `
      <div class="sa-typing-pill" role="status" aria-live="polite">
        <span>${escapeHtml(stateInfo.label)}</span>
        <span class="sa-typing-dots" aria-hidden="true"><span></span><span></span><span></span></span>
      </div>
    `
    : "";

  return listHtml + busyHtml;
}

function renderQuickChipsHtml() {
  return QUICK_SUGGESTIONS.map((item) => `
    <button type="button" class="sa-quick-chip" data-sa-prompt="${escapeHtml(item.prompt)}">
      <i data-lucide="${escapeHtml(item.icon)}"></i>
      <span>${escapeHtml(item.label)}</span>
    </button>
  `).join("");
}

/* ============================================================================
 * 1. فقاعة المساعدة العائمة + النافذة الزجاجية (تُركَّب مرة واحدة في app.js)
 * ========================================================================== */
export function cleanupWidget() {
  AssistantState.widgetOpen = false;
  if (widgetController) {
    widgetController.destroy();
    widgetController = null;
  }
}

/** فتح/إغلاق نافذة المساعدة من زرها داخل الدوك السفلي العائم. */
export function toggleAssistantWidget(ctx = {}) {
  if (ctx && (ctx.navigate || ctx.promptLogin)) lastCtx = ctx;
  if (!AssistantState.widgetOpen && !requireRegistered(ctx)) return false;
  AssistantState.widgetOpen = !AssistantState.widgetOpen;
  if (AssistantState.widgetOpen) {
    ensureInitialGreeting();
    setVisualState("welcome", 2400);
    trackTimer(() => document.querySelector("#sa-widget-input")?.focus(), 80);
  } else {
    notifyViews();
  }
  return AssistantState.widgetOpen;
}

export function mountAssistantWidget(ctx = {}) {
  lastCtx = ctx;
  cleanupWidget();
  ensureInitialGreeting();

  let host = document.getElementById("safaqat-assistant-widget");
  if (!host) {
    host = document.createElement("div");
    host.id = "safaqat-assistant-widget";
    document.body.appendChild(host);
  }
  host.className = "sa-widget-root";

  const paintWidget = () => {
    if (!host.isConnected) return;
    const meta = getPersonaMeta(AssistantState.persona);
    const st = meta.states[AssistantState.visualState] || meta.states.idle;
    const prevInputVal = host.querySelector("#sa-widget-input")?.value || "";
    const hadFocus = document.activeElement?.id === "sa-widget-input";

    host.innerHTML = `
      ${AssistantState.widgetOpen ? `
        <section
          id="sa-widget-panel"
          class="sa-panel"
          role="dialog"
          aria-modal="false"
          aria-label="نافذة المساعدة — ${escapeHtml(meta.name)}"
        >
          <div class="sa-panel-header">
            <div class="sa-panel-head-top">
              <div class="sa-persona-meta">
                ${buildAvatarHtml(AssistantState.persona, { size: "md", state: AssistantState.visualState })}
                <div>
                  <h3>${escapeHtml(meta.name)}</h3>
                  <span class="sa-state-caption">
                    <i data-lucide="${escapeHtml(st.icon)}"></i>
                    <span>${escapeHtml(st.label)}</span>
                  </span>
                </div>
              </div>

              <div class="sa-panel-head-actions">
                <button
                  type="button"
                  class="icon-only-btn"
                  id="sa-btn-expand-page"
                  aria-label="فتح المساعدة في صفحة كاملة"
                  title="صفحة كاملة"
                >
                  <i data-lucide="maximize-2"></i>
                </button>
                <button
                  type="button"
                  class="icon-only-btn"
                  id="sa-btn-close-panel"
                  aria-label="إغلاق نافذة المساعدة"
                  title="إغلاق"
                >
                  <i data-lucide="x"></i>
                </button>
              </div>
            </div>

          </div>

          <div class="sa-messages" id="sa-widget-messages" aria-live="polite">
            ${renderMessagesHtml()}
          </div>

          <div class="sa-quick-chips" aria-label="اختصارات سريعة">
            ${renderQuickChipsHtml()}
          </div>

          <form class="sa-input-form" id="sa-widget-form">
            <input
              type="text"
              id="sa-widget-input"
              class="sa-input-field"
              placeholder="اسأل ${escapeHtml(meta.name)} عن كتاب أو اشتراك..."
              autocomplete="off"
              value="${escapeHtml(prevInputVal)}"
              aria-label="اكتب سؤالك للمساعد"
            />
            <button type="submit" class="sa-send-btn" ${AssistantState.busy ? "disabled" : ""} aria-label="إرسال الرسالة">
              <i data-lucide="send"></i>
            </button>
          </form>
        </section>
      ` : ""}

    `;

    // ربط أحداث النافذة (الفتح من زر المساعدة داخل الدوك السفلي)
    host.querySelector("#sa-btn-close-panel")?.addEventListener("click", () => {
      AssistantState.widgetOpen = false;
      notifyViews();
      trackTimer(() => document.querySelector(".dock-assistant-btn")?.focus(), 40);
    });

    host.querySelector("#sa-btn-expand-page")?.addEventListener("click", () => {
      if (!requireRegistered(ctx)) return;
      AssistantState.widgetOpen = false;
      notifyViews();
      ctx.navigate?.("assistant");
    });

    bindAssistantActions(host, ctx);

    const form = host.querySelector("#sa-widget-form");
    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = host.querySelector("#sa-widget-input");
      const val = inp?.value || "";
      if (inp) inp.value = "";
      handleUserMessage(val, ctx);
    });

    const msgBox = host.querySelector("#sa-widget-messages");
    if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;

    if (hadFocus && AssistantState.widgetOpen) {
      host.querySelector("#sa-widget-input")?.focus();
    }

    refreshIcons(host);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape" && AssistantState.widgetOpen) {
      AssistantState.widgetOpen = false;
      notifyViews();
      trackTimer(() => document.querySelector(".dock-assistant-btn")?.focus(), 40);
    }
  };

  document.addEventListener("keydown", onKeyDown);
  listeners.add(paintWidget);
  paintWidget();

  widgetController = {
    setVisible(visible) {
      host.classList.toggle("hidden", !visible);
    },
    destroy() {
      document.removeEventListener("keydown", onKeyDown);
      listeners.delete(paintWidget);
      if (listeners.size === 0) clearAllAssistantTimers();
      host.remove();
    }
  };

  return widgetController;
}

/* ============================================================================
 * 2. نسخة الصفحة الكاملة للمساعدة (تعمل كمسار ?p=assistant في app.js)
 * ========================================================================== */
export function cleanup() {
  if (pageController) {
    pageController.destroy();
    pageController = null;
  }
  widgetController?.setVisible(true);
}

export async function render(container, ctx = {}) {
  lastCtx = ctx;
  cleanup();

  // صفحة ?p=assistant لأصحاب الحسابات المسجلة فقط: غير المسجل لا تُفتح له المحادثة
  if (!isRegisteredUser()) {
    widgetController?.setVisible(true);
    const metaLocked = getPersonaMeta(AssistantState.persona);
    updateSeoMeta({
      title: `المساعدة مع ${metaLocked.name} | ${Store.labels.siteName}`,
      description: `المساعد الشخصي في ${Store.labels.siteName} متاح لأصحاب الحسابات المسجلة.`
    });
    container.innerHTML = `
      <section class="glass-card sa-locked-card" aria-label="المساعد لأصحاب الحسابات المسجلة">
        ${buildAvatarHtml(AssistantState.persona, { size: "lg", state: "welcome" })}
        <h1 style="font-size:1.3rem;">المساعد لأصحاب الحسابات المسجلة</h1>
        <p class="text-muted" style="line-height:1.8;max-width:460px;">
          سجّل دخولك أو أنشئ حسابك عشان تتحدث مع ${escapeHtml(metaLocked.name)}،
          وترشّح لك الكتب وتتابع طلباتك واشتراكك من حسابك.
        </p>
        <button type="button" class="btn btn-primary" id="sa-locked-login">
          <i data-lucide="log-in"></i>
          <span>تسجيل الدخول أو إنشاء حساب</span>
        </button>
      </section>
    `;
    container.querySelector("#sa-locked-login")?.addEventListener("click", () => requireRegistered(ctx));
    refreshIcons(container);
    return;
  }

  ensureInitialGreeting();

  // إخفاء الفقاعة العائمة مؤقتاً أثناء فتح الصفحة الكاملة منعاً للازدواج
  widgetController?.setVisible(false);

  const metaInit = getPersonaMeta(AssistantState.persona);
  updateSeoMeta({
    title: `المساعدة مع ${metaInit.name} | ${Store.labels.siteName}`,
    description: `تحدث مع ${metaInit.name} للبحث عن الكتب، ترشيح الروايات، ومعرفة تفاصيل الاشتراكات والطلبات في ${Store.labels.siteName}.`
  });

  const paintPage = () => {
    if (!container.isConnected) return;
    const meta = getPersonaMeta(AssistantState.persona);
    const st = meta.states[AssistantState.visualState] || meta.states.idle;
    const prevVal = container.querySelector("#sa-page-input")?.value || "";
    const hadFocus = document.activeElement?.id === "sa-page-input";

    container.innerHTML = `
      <div class="sa-page-grid">
        <!-- البطاقة الجانبية للأفاتار الحي (اختيار الشخصية من إعدادات الحساب فقط) -->
        <aside class="glass-card sa-page-sidebar" aria-label="معلومات المساعد">
          ${buildAvatarHtml(AssistantState.persona, { size: "lg", state: AssistantState.visualState })}

          <div>
            <h1 style="font-size:1.35rem;">${escapeHtml(meta.name)}</h1>
            <small class="text-muted" style="display:block;margin-top:2px;">${escapeHtml(meta.role)}</small>
            <div style="margin-top:8px;">
              <span class="badge badge-brand">
                <i data-lucide="${escapeHtml(st.icon)}"></i>
                <span>${escapeHtml(st.label)}</span>
              </span>
            </div>
          </div>

          <p class="sa-page-bio">${escapeHtml(meta.bio)}</p>

          <div class="sa-page-capabilities">
            <div class="sa-cap-item">
              <i data-lucide="book-open"></i>
              <span>ترشيح وبحث مباشر في رفوف المتجر</span>
            </div>
            <div class="sa-cap-item">
              <i data-lucide="crown"></i>
              <span>شرح باقات الاشتراك وتطبيق «${escapeHtml(Store.labels.appName || "ص")}»</span>
            </div>
            <div class="sa-cap-item">
              <i data-lucide="receipt"></i>
              <span>توجيه سريع للسلة والطلبات والدعم</span>
            </div>
          </div>
        </aside>

        <!-- مساحة المحادثة الكاملة -->
        <section class="glass-card sa-page-chat-card" aria-label="محادثة المساعدة">
          <div class="sa-page-chat-bar">
            <div style="display:flex;align-items:center;gap:8px;">
              <i data-lucide="message-circle" style="width:19px;height:19px;color:var(--brand-500);"></i>
              <strong>محادثة المساعدة مع ${escapeHtml(meta.name)}</strong>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="sa-page-reset-chat">
              <i data-lucide="rotate-ccw"></i>
              <span>محادثة جديدة</span>
            </button>
          </div>

          <div class="sa-messages" id="sa-page-messages" aria-live="polite">
            ${renderMessagesHtml()}
          </div>

          <div class="sa-quick-chips" aria-label="اقتراحات سريعة">
            ${renderQuickChipsHtml()}
          </div>

          <form class="sa-input-form" id="sa-page-form">
            <input
              type="text"
              id="sa-page-input"
              class="sa-input-field"
              placeholder="اكتب اسم كتاب، مؤلف، أو استفسارك لـ ${escapeHtml(meta.name)}..."
              autocomplete="off"
              value="${escapeHtml(prevVal)}"
              aria-label="اكتب رسالتك للمساعد"
            />
            <button type="submit" class="sa-send-btn" ${AssistantState.busy ? "disabled" : ""} aria-label="إرسال الرسالة">
              <i data-lucide="send"></i>
            </button>
          </form>
        </section>
      </div>
    `;

    bindAssistantActions(container, ctx);

    container.querySelector("#sa-page-reset-chat")?.addEventListener("click", () => {
      const m = getPersonaMeta(AssistantState.persona);
      AssistantState.messages = [
        {
          id: `m_${Date.now()}`,
          role: "assistant",
          text: m.shortGreeting,
          links: [
            { label: "تصفح المكتبة", route: "catalog", icon: "book-open" },
            { label: "باقات تطبيق ص", route: "subscriptions", icon: "crown" }
          ]
        }
      ];
      setVisualState("welcome", 2200);
    });

    container.querySelector("#sa-page-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = container.querySelector("#sa-page-input");
      const val = inp?.value || "";
      if (inp) inp.value = "";
      handleUserMessage(val, ctx);
    });

    const msgBox = container.querySelector("#sa-page-messages");
    if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;

    if (hadFocus) {
      container.querySelector("#sa-page-input")?.focus();
    }

    refreshIcons(container);
  };

  listeners.add(paintPage);
  setVisualState("welcome", 2400);

  pageController = {
    destroy() {
      listeners.delete(paintPage);
      if (listeners.size === 0) clearAllAssistantTimers();
    }
  };
}
