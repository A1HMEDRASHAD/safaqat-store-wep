/* ============================================================================
 * js/modules/assistant-view.js
 * مكوّن المساعدة «مي» وبديلها «راوي» — لأصحاب الحسابات المسجلة فقط:
 * نافذة محادثة واحدة داخل الموقع (mountAssistantWidget) تُفتح من صورة
 * الشخصية في الشريط السفلي، وتكبر الصورة داخل المحادثة نفسها — لا صفحة
 * منفصلة ولا أجسام فوق الشريط. اختيار الشخصية وكل الإعدادات
 * من إعدادات الحساب الشخصية فقط (account-hub)، لا من هنا.
 * مترابطة بالكامل مع بيانات Store الفعلية ومزودة بدوال تنظيف دقيقة
 * ========================================================================== */

import { Store, addToCart, clearCart, getCartTotalCount, isVipSubscriber, ensureAllAuthors } from "../core/store.js";
import { createBookOrderViaBridge, cancelOrderViaBridge } from "../core/bridge-client.js";
import { addressFullLine, addressTitle, sortAddresses } from "../core/address-book.js";
import { auth, db, collection, doc, getDoc, getDocs, addDoc, query, where, limit, serverTimestamp, getFreshIdToken } from "../core/firebase-client.js";
import { refreshIcons, escapeHtml, updateSeoMeta, formatCurrency, confirmAction, showToast } from "../core/ui.js";
import { orderCurrencySymbol } from "../core/currency.js";
import { getLanguage, t, formatDate } from "../i18n.js";
import {
  getSavedPersona,
  savePersona,
  getPersonaMeta,
  getAssistantPrefs,
  buildAvatarHtml
} from "./assistant-avatars.js";

const QUICK_SUGGESTIONS = [
  { label: "رشّح لي كتاباً", prompt: "رشّح لي كتاباً مميزاً من المتجر", icon: "sparkles" },
  { label: "باقات الاشتراك", prompt: "كيف أشترك في تطبيق SAAD؟", icon: "crown" },
  { label: "العروض والباكجات", prompt: "ما هي العروض والباكجات المتاحة؟", icon: "gift" },
  { label: "سلة المشتريات", prompt: "اعرض لي حالة سلتي", icon: "shopping-bag" }
];

const AssistantState = {
  persona: getSavedPersona(), // "mai" | "rawi"
  visualState: "idle",        // "idle" | "welcome" | "thinking" | "typing"
  widgetOpen: false,
  messages: [],
  busy: false,
  userMsgCount: 0,
  longChatNoted: false,
  pending: null,
  maintenance: null,
  sidebarOpen: false,
  consentUid: null,
  consentGranted: false
};

const activeTimers = new Set();
const listeners = new Set();

let widgetController = null;

/* المساعد لأصحاب الحسابات المسجلة فقط — auth.currentUser يغطي لحظة ما قبل مزامنة Store */
function isRegisteredUser() {
  return Boolean(Store.user?.uid || auth?.currentUser?.uid);
}

function requireRegistered(ctx) {
  if (isRegisteredUser()) return true;
  AssistantState.widgetOpen = false;
  notifyViews();
  (ctx?.promptLogin || lastCtx.promptLogin)?.(t("المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أو أنشئ حسابك عشان تتحدث مع مي أو راوي وتستفيد من مساعدتك الشخصية."));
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
    text: t(meta.shortGreeting),
links: []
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

/* الأفاتار ثابت: نصف علوي فقط، بلا وضعيات أو مؤقّتات. */
function stopAssistantLife() {}
function startAssistantLife() {}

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
        text: t(meta.shortGreeting),
links: []
      }
    ];
  } else {
    AssistantState.messages.push({
      id: `m_${Date.now()}`,
      role: "assistant",
      text: t(safe === "mai"
        ? "أهلاً بيك، معاك مي دلوقتي! نكمّل من حيث وقفنا؟"
        : "حيّاك، معاك راوي الحين! جاهز نكمّل جولتنا بين الكتب."),
      links: []
    });
  }

  setVisualState("welcome", 2600);
  if (AssistantState.widgetOpen) startAssistantLife({ welcome: true });
  if (dispatch) {
    try { window.dispatchEvent(new CustomEvent("safaqat:assistant-persona", { detail: { persona: safe } })); } catch (_) {}
  }
}

/* اختيار الشخصية يأتي من إعدادات الحساب الشخصية فقط — نلتقطه هنا لتحديث المحادثة والدوك */
if (typeof window !== "undefined") {
  window.addEventListener("saad:language", () => notifyViews());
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
function consentKeyForUser() {
  const uid = Store.user?.uid;
  return uid ? `${CONSENT_KEY}:${uid}` : `${CONSENT_KEY}:guest`;
}
/** مسح حالة المساعد عند تسجيل الخروج لحماية الخصوصية على الأجهزة المشتركة. */
export function resetAssistantSessionState() {
  AssistantState.widgetOpen = false;
  AssistantState.messages = [];
  AssistantState.pending = null;
  AssistantState.busy = false;
  AssistantState.consentUid = null;
  AssistantState.consentGranted = false;
  AssistantState.userMsgCount = 0;
  AssistantState.longChatNoted = false;
  lastPicks = [];
  try {
    Object.keys(localStorage).forEach((k) => {
      if (k === CONSENT_KEY || k.startsWith(`${CONSENT_KEY}:`)) localStorage.removeItem(k);
    });
  } catch (_) {}
  notifyViews();
}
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

function pushAssistant(text, links = [], actions = [], cards = [], approval = null) {
  /* النصوص المحلية تُترجم من القاموس؛ رد النموذج يصل بلغة المستخدم أصلاً ({raw:true}).
     بطاقة الموافقة (approval) تبقى كما هي في النسخة الأحدث. */
  const raw = approval?.raw === true;
  AssistantState.messages.push({ id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, role: "assistant", text: raw ? text : t(text), links, actions, cards, approval: raw ? null : approval });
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
  const currency = Store.settings.currency || "ج.م";
  const lines = picks.map((b) => `• ${b.title}${b.authorName ? ` — ${b.authorName}` : ""}${b.paperPrice ? ` (${formatCurrency(b.paperPrice, currency)})` : ""}`).join("\n");
  return { text: intro, links: [], actions: [], cards: picks.map(bookCard) };
}

/* بطاقات غنية داخل المحادثة: كتاب/مؤلف/فاتورة ببيانات حقيقية في مكانها */
function bookCard(b) {
  const currency = Store.settings.currency || "ج.م";
  return { kind: "book", id: b.id, title: b.title, author: b.authorName || "", cover: b.coverUrl || b.cover || "",
    meta: [b.category, b.branchName].filter(Boolean).join(" · "),
    price: b.paperPrice ? formatCurrency(b.paperPrice, currency) : "", route: `book/${b.id}` };
}
function authorCard(a) {
  return { kind: "author", id: a.id, title: a.name, cover: a.photoUrl || a.avatarUrl || a.imageUrl || "",
    meta: a.bio ? String(a.bio).slice(0, 120) : "من مؤلفي الدار", route: `author/${a.id}` };
}
function invoiceCard(o) {
  const currency = Store.settings.currency || "ج.م";
  const total = o.total ?? o.grandTotal ?? o.totalAmount;
  const items = Array.isArray(o.items) ? o.items : [];
  return { kind: "invoice", id: o.id, code: String(o.orderNumber || o.invoiceNumber || o.id.slice(0, 12)).replace(/^#/, ""),
    status: ORDER_STATUS_AR[o.status] || o.status || "جديد",
    total: total != null ? formatCurrency(total, orderCurrencySymbol(o, currency)) : "",
    date: o.createdAt ? fmtDate(o.createdAt) : "",
    items: items.slice(0, 6).map((i) => `${i.title || i.name || "منتج"} × ${i.qty || i.quantity || 1}`),
    route: "account/orders" };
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
  try { if (granted) localStorage.setItem(consentKeyForUser(), new Date().toISOString()); } catch (_) {}
  if (Store.user) {
    try {
      await addDoc(collection(db, "users", Store.user.uid, "assistant_consents"), {
        granted, scope: "تنفيذ داخل الموقع بطلب المستخدم وموافقة كل إجراء حساس",
        persona: AssistantState.persona, at: serverTimestamp()
      });
      AssistantState.consentUid = Store.user.uid;
      AssistantState.consentGranted = Boolean(granted);
    } catch (_) {}
  }
  recordAudit("consent", { granted });
}

async function hasConsent() {
  let local = false;
  try { local = Boolean(localStorage.getItem(consentKeyForUser())); } catch (_) {}
  if (local) {
    if (Store.user && AssistantState.consentUid !== Store.user.uid) writeConsentRecord(true);
    return true;
  }
  if (Store.user) {
    if (AssistantState.consentUid === Store.user.uid && AssistantState.consentGranted) return true;
    try {
      const snap = await getDocs(query(collection(db, "users", Store.user.uid, "assistant_consents"), limit(20)));
      const granted = snap.docs.some((d) => d.data()?.granted === true);
      if (granted) {
        AssistantState.consentUid = Store.user.uid;
        AssistantState.consentGranted = true;
        try { localStorage.setItem(consentKeyForUser(), new Date().toISOString()); } catch (_) {}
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
  return Number.isNaN(d.getTime()) ? String(v) : formatDate(d, { year: "numeric", month: "long", day: "numeric" });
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
      const snap = await getDocs(query(collection(db, "orders"), where("userId", "==", Store.user.uid), limit(50)));
      const orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      recordAction(action, "done");
      if (!orders.length) {
        pushAssistant("لا طلبات في حسابك بعد. نبدأ من المكتبة؟", [{ label: "تصفح المكتبة", route: "catalog", icon: "book-open" }]);
        return;
      }
      const wanted = String(action.query || "").replace(/^#/, "").trim();
      const picked = wanted ? orders.filter((o) => String(o.orderNumber || o.invoiceNumber || o.id).replace(/^#/, "").includes(wanted)) : orders.slice(0, 5);
      if (wanted && !picked.length) { pushAssistant(`بحثت في فواتير حسابك ولم أجد فاتورة برقم ${wanted}. تأكد من الرقم أو قل «فواتيري» أعرضها لك.`); return; }
      pushAssistant(wanted ? "هذه فاتورتك:" : `طلباتك وفواتيرك (${orders.length}):`, [], [], picked.map(invoiceCard));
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
    if (action.type === "buy") {
      if (!Store.user || Store.user.emailVerified === false) { pushAssistant("الشراء بحساب موثّق فقط. سجّل دخولك ووثّق بريدك ثم اطلب مني مجدداً.", [], [{ label: "تسجيل الدخول", kind: "login", icon: "log-in" }]); return; }
      const addrSnap = await getDocs(collection(db, "users", Store.user.uid, "addresses"));
      const addresses = sortAddresses(addrSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      const book = action.bookId ? Store.books.find((b) => b.id === action.bookId) : null;
      const items = book ? [{ id: book.id, title: book.title, qty: 1, type: "book" }] : Store.cart.map((i) => ({ id: i.id, title: i.title, qty: i.qty || 1, type: i.type || "book" }));
      if (!items.length) { pushAssistant("سلتك فارغة. قل لي اسم الرواية التي تريد شراءها أعرضها لك هنا."); return; }
      if (!addresses.length) { pushAssistant("قبل الشراء أحتاج عنوان توصيل محفوظاً في حسابك. أضفه مرة واحدة من «عناويني» ثم قل لي اشترِ، وسأعرض بطاقة الموافقة هنا.", [{ label: "إضافة عنواني", route: "account/addresses", icon: "map-pin" }]); return; }
      AssistantState.pending = { action: { type: "buy_execute", items, fromCart: !book, idempotencyKey: `assistant-${Store.user.uid}-${Date.now()}` }, stage: "approval" };
      pushAssistant("بطاقة موافقة الشراء — راجع واختر عنوان التوصيل:", [], [
        ...addresses.slice(0, 5).map((a) => ({ label: `موافق، اشترِ إلى: ${addressTitle(a)}`, kind: "approve-buy", addressId: a.id, icon: "check" })),
        { label: "إلغاء", kind: "confirm-no", icon: "x" }
      ], book ? [bookCard(book)] : [], {
        title: book ? `أوافق أن أشتري «${book.title}»؟` : "أوافق أن أشتري ما في سلتي؟",
        lines: [...items.map((i) => `${i.title} × ${i.qty}`), "الدفع عند الاستلام، والسعر والشحن النهائيان يحسمهما النظام عند إصدار الفاتورة وتظهر لك هنا.", ...addresses.slice(0, 5).map((a) => `${addressTitle(a)}: ${addressFullLine(a)}`)]
      });
      return;
    }
    if (action.type === "buy_execute") {
      const addrSnap = await getDoc(doc(db, "users", Store.user.uid, "addresses", action.addressId));
      if (!addrSnap.exists()) { pushAssistant("لم أجد هذا العنوان في حسابك، اختر عنواناً آخر."); return; }
      const a = addrSnap.data();
      const created = await createBookOrderViaBridge({
        items: action.items,
        customer: { name: a.recipientName || Store.user.displayName || "", phone: a.phone || "",
          address: addressFullLine(a), country: a.country || "", region: a.region || "", city: a.city || "" },
        shipping: { country: a.country || "", region: a.region || "", city: a.city || "" },
        mapsUrl: a.mapsUrl || "", paymentMode: "whatsapp_cod", idempotencyKey: action.idempotencyKey
      });
      recordAction({ type: "buy", title: action.items.map((i) => i.title).join("، ") }, "done");
      if (action.fromCart) await clearCart().catch(() => {});
      pushAssistant("تم الشراء بموافقتك، وهذه فاتورتك:", [], [], [invoiceCard({ id: created.orderId || created.id || "", orderNumber: created.orderNumber, status: created.status || "pending_whatsapp", total: created.total, items: created.items || action.items, createdAt: new Date() })]);
      return;
    }
    if (action.type === "cancel_order") {
      if (!Store.user) { pushAssistant("سجّل دخولك أولاً لأصل إلى طلباتك وحدك.", [], [{ label: "تسجيل الدخول", kind: "login", icon: "log-in" }]); return; }
      const snap = await getDocs(query(collection(db, "orders"), where("userId", "==", Store.user.uid), limit(50)));
      const orders = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => (y.createdAt?.seconds || 0) - (x.createdAt?.seconds || 0));
      const wanted = String(action.query || "").replace(/^#/, "");
      const order = wanted ? orders.find((o) => String(o.orderNumber || o.id).replace(/^#/, "").includes(wanted)) : orders.find((o) => ["pending_whatsapp", "pending_payment", "new", "pending"].includes(o.status));
      if (!order) { pushAssistant(wanted ? `لم أجد طلباً برقم ${wanted} في حسابك.` : "لا طلب قابل للإلغاء في حسابك حالياً."); return; }
      AssistantState.pending = { action: { type: "cancel_execute", orderId: order.id }, stage: "approval" };
      pushAssistant("بطاقة موافقة الإلغاء:", [], [
        { label: "موافق، ألغِ الطلب", kind: "confirm-yes", icon: "check" },
        { label: "تراجع", kind: "confirm-no", icon: "x" }
      ], [invoiceCard(order)], { title: "أوافق أن ألغي هذا الطلب؟", lines: ["سيُعاد المخزون والكوبون إن وجد، ولا يمكن التراجع بعد التنفيذ."] });
      return;
    }
    if (action.type === "cancel_execute") {
      await cancelOrderViaBridge(action.orderId);
      recordAction({ type: "cancel_order" }, "done");
      pushAssistant("تم إلغاء طلبك بموافقتك.");
      return;
    }
    if (action.type === "addresses") {
      if (!Store.user) { pushAssistant("سجّل دخولك أولاً لأعرض عناوينك وحدك.", [], [{ label: "تسجيل الدخول", kind: "login", icon: "log-in" }]); return; }
      const snap = await getDocs(collection(db, "users", Store.user.uid, "addresses"));
      const addresses = sortAddresses(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      if (!addresses.length) { pushAssistant("لا عناوين محفوظة في حسابك بعد.", [{ label: "إضافة عنوان", route: "account/addresses", icon: "map-pin" }]); return; }
      pushAssistant("عناوينك المحفوظة:", [{ label: "إدارة عناويني", route: "account/addresses", icon: "map-pin" }], [],
        addresses.map((a) => ({ kind: "address", id: a.id, title: addressTitle(a) + (a.isDefault ? " (الافتراضي)" : ""), meta: addressFullLine(a), route: "account/addresses" })));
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

async function handleActionButton(kind, bookId, ctx, addressId = "") {
  if (kind === "consent-yes" || kind === "confirm-yes") return resolvePending(true, ctx);
  if (kind === "consent-no" || kind === "confirm-no") return resolvePending(false, ctx);
  if (kind === "approve-buy") {
    const pending = AssistantState.pending; AssistantState.pending = null;
    if (!pending || pending.action.type !== "buy_execute") return;
    return executeAction({ ...pending.action, addressId }, ctx);
  }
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
    btn.addEventListener("click", async () => {
      if (btn.disabled || btn.dataset.busy === "1") return;
      btn.dataset.busy = "1";
      btn.disabled = true;
      btn.setAttribute("aria-busy", "true");
      try {
        await handleActionButton(btn.getAttribute("data-sa-action"), btn.getAttribute("data-sa-book"), ctx, btn.getAttribute("data-sa-address"));
      } finally {
        delete btn.dataset.busy;
        btn.disabled = false;
        btn.removeAttribute("aria-busy");
      }
    });
  });
  root.querySelectorAll("[data-sa-prompt]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (AssistantState.busy || btn.disabled) return;
      await handleUserMessage(btn.getAttribute("data-sa-prompt"), ctx);
    });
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

  // شراء/إلغاء/عناوين ببطاقة موافقة صريحة
  if (/(الغ|ألغ|كنسل)/.test(q) && /(طلب|فاتوره)/.test(q)) {
    const code = (text.match(/#?([A-Za-z0-9-]{4,})/g) || []).map((x) => x.replace(/^#/, "")).find((x) => /\d/.test(x)) || "";
    await requestAction({ type: "cancel_order", query: code }, ctx); return true;
  }
  if (/(عناويني|عناوين الشحن|عنواني المحفوظ)/.test(q)) { await requestAction({ type: "addresses" }, ctx); return true; }
  if (/(اشتري|اشتر|اطلب|اكمل الشراء|أكمل الشراء|اعتمد الطلب|نفذ الشراء)/.test(q)) {
    const book = findBookInText(text) || lastPicks[0] || null;
    await requestAction({ type: "buy", bookId: book?.id || "" }, ctx); return true;
  }
  // إضافة للسلة
  if (/(اضف|ضيف|حط|ضع|زود)/.test(q) && /(سله|سلتي)/.test(q) || /للسله|الى السله|في السله/.test(q) && /(اضف|ضيف|حط|ضع)/.test(q)) {
    const book = findBookInText(text) || lastPicks[0] || null;
    if (!book) {
      const picks = pickBooks(() => true);
      const r = picksReply("أي كتاب أضيفه لك؟ هذه مختارات، أو اكتب اسم الكتاب:", picks);
      pushAssistant(r.text, r.links, r.actions, r.cards || []);
      return true;
    }
    await requestAction({ type: "add_cart", bookId: book.id, title: book.title }, ctx,
      { confirm: true, confirmText: `أضيف «${book.title}» إلى سلتك الآن؟` });
    return true;
  }

  // بيانات المستخدم
  if (/طلباتي|فواتيري|فاتورتي|حاله طلبي|طلبات|فواتير/.test(q) && /(طلباتي|فواتيري|فاتورتي|حال|اعرض|شوف|وريني|اين|فين)/.test(q)) {
    const code = (text.match(/#?([A-Za-z0-9-]{4,})/g) || []).map((x) => x.replace(/^#/, "")).find((x) => /\d/.test(x)) || "";
    await requestAction({ type: "orders", query: /اخر|أخر|احدث|أحدث/.test(q) ? "" : code }, ctx);
    return true;
  }
  if (/اشتراكي|باقتي|حاله اشتراك/.test(q)) {
    await requestAction({ type: "subscription" }, ctx);
    return true;
  }
  if (/سلتي|حاله سله|ايش في السله|في سلتي/.test(q)) {
    await requestAction({ type: "cart_status" }, ctx, { confirm: false });
    return true;
  }

  // تنقل صريح داخل الموقع
  const navVerb = /(وديني|خذني|افتح|روح|انتقل|وصلني|ادخل|ودي|اروح|نروح)/.test(q);
  if (navVerb && /(مساعد|مي|راوي)/.test(q) && !/(مكتبه|كتاب|حساب|سله|طلبات|اشتراك|عروض|مؤلف)/.test(q)) {
    pushAssistant("أنا هنا معك في المحادثة نفسها، تفضّل اسألني عمّا تحتاجه.");
    return true;
  }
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
      [/(رئيسيه|البدايه|الرئيسي)/, "home", "الرئيسية"]
    ];
    for (const [re, route] of targets) {
      if (re.test(q)) { await requestAction({ type: "navigate", route }, ctx); return true; }
    }
  }

  // سعر كتاب بالاسم
  if (/(سعر|بكم|ثمن)/.test(q)) {
    const book = findBookInText(text);
    if (book) {
      const currency = Store.settings.currency || "ج.م";
      pushAssistant(`«${book.title}»${book.paperPrice ? ` سعره الورقي ${formatCurrency(book.paperPrice, currency)}` : ""}:`, [],
        [{ label: "أضف للسلة", kind: "add-cart", bookId: book.id, icon: "shopping-bag" }], [bookCard(book)]);
      return true;
    }
  }

  // تتبع الطلب: خطوات واضحة وبطاقة طلبات، لا رد عام
  if (/(اتابع|تتبع|متابعه|وين|اين|فين|وصل)/.test(q) && /(طلب|شحنه|شحنتي)/.test(q)) {
    pushAssistant("لتتبع طلبك:\n1) افتح «طلباتي» من حسابك.\n2) اختر الطلب لترى حالته الحالية ورقم الفاتورة.\n3) عند الشحن تظهر حالة التوصيل في بطاقة الطلب نفسها.\nقل «طلباتي» وأعرض بطاقات طلباتك هنا مباشرة بعد تأكيدك.",
      [{ label: "طلباتي", route: "account/orders", icon: "receipt" }]);
    return true;
  }

  // عنوان كتاب دقيق أولاً: أي ذكر لعنوان موجود يعرض بطاقته وحده،
  // قبل الترشيح بالمزاج/الفئة حتى لا تظهر بطاقات خاطئة.
  {
    const exact = Store.books.find((b) => {
      const t = normalizeAr(b.title);
      return t.length >= 3 && q.includes(t);
    });
    if (exact) {
      lastPicks = [exact];
      pushAssistant(`هذا «${exact.title}»${exact.authorName ? ` لـ ${exact.authorName}` : ""}:`, [],
        [{ label: "أضف للسلة", kind: "add-cart", bookId: exact.id, icon: "shopping-bag" }], [bookCard(exact)]);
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
      pushAssistant(r.text, r.links, r.actions, r.cards || []);
      return true;
    }
  }

  // بحث كتاب/مؤلف بالاسم
  if (/(ابحث|دور|في كتاب|عندكم|هل يوجد|موجود)/.test(q)) {
    const book = findBookInText(text);
    if (book) {
      lastPicks = [book];
      pushAssistant(`هذا «${book.title}»${book.authorName ? ` لـ ${book.authorName}` : ""}:`, [],
        [{ label: "أضف للسلة", kind: "add-cart", bookId: book.id, icon: "shopping-bag" }], [bookCard(book)]);
      return true;
    }
    const author = await findAuthorInText(text);
    if (author) {
      pushAssistant(`هذا ${author.name}:`, [], [], [authorCard(author)]);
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
    const token = await getFreshIdToken().catch(() => null);
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/ai/chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({ surface: "store", persona: AssistantState.persona, message: text, language: getLanguage(), messages: AssistantState.messages.slice(-7, -1).map((m) => ({ role: m.role, content: m.text })), context: ("Reply language: " + ({ ar: "Arabic", en: "English", tr: "Turkish" }[getLanguage()] || "Arabic") + " — reply only in this language (book/author names stay as-is).\nأسلوب الرد: " + (AssistantState.persona === "mai" ? "ودود دافئ بعبارات مثل أهلاً بيك وتحب ودلوقتي، بلا مبالغة" : "ودود راقٍ بعبارات مثل حيّاك وش تدوّر والحين، بلا مبالغة") + "\nالشخصية: " + AssistantState.persona + "\nالفئات: " + categories.join("، ") + "\nعناوين من كتالوج الدار: " + catalogTitles.join("، ")).slice(0, 3500) }),
      signal: controller.signal
    });
    let data = await res.json().catch(() => null);
    if (!res.ok && data?.code !== "AI_QUOTA") {
      // إعادة محاولة واحدة بلا توكن: توكن منتهٍ لا يحجب سؤالاً عاماً
      const retry = await fetch(`${API_BASE}/ai/chat`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ surface: "store", persona: AssistantState.persona, message: text }), signal: controller.signal }).catch(() => null);
      if (retry) { data = await retry.json().catch(() => null); if (retry.ok && data?.reply) return String(data.reply).trim(); }
      return null;
    }
    if (!res.ok) { if (data?.code === "AI_QUOTA") AssistantState.maintenance = { resetAt: data.resetAt || null, retryAfterSeconds: data.retryAfterSeconds || null }; return null; }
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
  const appName = Store.labels.appName || "SAAD";
  const isMai = AssistantState.persona === "mai";

  const book = findBookInText(userText);
  if (book) {
    lastPicks = [book];
    return { text: `هذا «${book.title}»:`, cards: [bookCard(book)],
      actions: [{ label: "أضف للسلة", kind: "add-cart", bookId: book.id, icon: "shopping-bag" }] };
  }
  if (/اشتراك|باقه|باقات|تطبيق|saad|vip/.test(q)) {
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
  if (/شكرا|تسلم|يعطيك العافيه/.test(q)) return { text: isMai ? "العفو، أنا معاك. تحب نكمّل في إيه؟" : "العفو، حاضر. وش نكمل فيه؟" };
  if (/كيف حالك|عامل ايه|اخبارك|شلونك/.test(q)) return { text: isMai ? "تمام الحمد لله، مبسوطة إني معاك. إنت عامل إيه النهاردة؟" : "بخير الحمد لله. أنت شلونك اليوم؟" };
  return { text: isMai
    ? `فهمتك. قلّي أكثر عن «${userText.slice(0, 60)}» وأساعدك فيه خطوة بخطوة، أو اطلب كتاباً أو فاتورتك أعرضها لك هنا مباشرة.`
    : `فهمتك. حدّد لي أكثر عن «${userText.slice(0, 60)}» وأمشي معك خطوة بخطوة، أو اطلب كتاباً أو فاتورتك أعرضها لك هنا مباشرة.` };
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
      if (aiReply) { AssistantState.maintenance = null; pushAssistant(aiReply, [], [], [], { raw: true }); }
      else if (AssistantState.maintenance) {
        const reset = AssistantState.maintenance.resetAt ? Date.parse(AssistantState.maintenance.resetAt) : 0;
        const mins = reset > Date.now() ? Math.max(1, Math.ceil((reset - Date.now()) / 60000)) : 0;
        pushAssistant("أنا تحت الصيانة مؤقتاً الآن ولا أستطيع المساعدة في هذه اللحظة." + (mins ? ` العودة المتوقعة بعد نحو ${mins} دقيقة، وسأعمل تلقائياً عندها.` : " لا أعرف موعد العودة بدقة بعد، جرّب بعد قليل وسأعمل تلقائياً متى عادت الخدمة."));
      } else {
        const reply = buildSmartStoreReply(text);
        pushAssistant(reply.text, reply.links || [], reply.actions || [], reply.cards || []);
      }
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
 * رسم رسائل المحادثة الوحيدة داخل الموقع
 * ========================================================================== */
function maintenanceActive() {
  const m = AssistantState.maintenance;
  if (!m) return false;
  const reset = m.resetAt ? Date.parse(m.resetAt) : 0;
  if (reset && reset <= Date.now()) { AssistantState.maintenance = null; return false; }
  return true;
}
function countdownText() {
  const m = AssistantState.maintenance;
  const reset = m?.resetAt ? Date.parse(m.resetAt) : 0;
  if (!reset || reset <= Date.now()) return "";
  let sec = Math.ceil((reset - Date.now()) / 1000);
  const h = Math.floor(sec / 3600); sec %= 3600;
  const mi = Math.floor(sec / 60); const se = sec % 60;
  return [h, mi, se].map((n) => String(n).padStart(2, "0")).join(":");
}
function conversationTitle() {
  const first = AssistantState.messages.find((m) => m.role === "user");
  return first ? first.text.slice(0, 48) : "محادثة حالية";
}
function renderMessagesHtml() {
  const meta = getPersonaMeta(AssistantState.persona);
  const stateInfo = meta.states[AssistantState.visualState] || meta.states.idle;

  const listHtml = AssistantState.messages.map((m) => `
    <div class="sa-msg-row ${m.role}">
      <div class="sa-bubble">${escapeHtml(m.text)}</div>
      ${m.approval ? `<div class="sa-approval-card"><b>${escapeHtml(m.approval.title)}</b>${(m.approval.lines || []).map((l) => `<small>${escapeHtml(l)}</small>`).join("")}</div>` : ""}
      ${Array.isArray(m.cards) ? m.cards.map((c) => `
        <button type="button" class="sa-rich-card" data-sa-route="${escapeHtml(c.route || "")}">
          ${c.cover ? `<img src="${escapeHtml(c.cover)}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="sa-rich-ico"><i data-lucide="${c.kind === "invoice" ? "receipt" : c.kind === "author" ? "feather" : "book-open"}"></i></span>`}
          <span class="sa-rich-body">
            <b>${escapeHtml(c.kind === "invoice" ? `${t("فاتورة ")}${c.code}` : c.title || "")}</b>
            ${c.author ? `<small>${escapeHtml(c.author)}</small>` : ""}
            ${c.meta ? `<small>${escapeHtml(c.meta)}</small>` : ""}
            ${c.kind === "invoice" ? `<small>${escapeHtml([c.status, c.date].filter(Boolean).join(" · "))}</small>${(c.items || []).map((i) => `<small>${escapeHtml(i)}</small>`).join("")}` : ""}
            ${c.price || c.total ? `<strong>${escapeHtml(c.price || c.total)}</strong>` : ""}
          </span>
        </button>`).join("") : ""}
      ${Array.isArray(m.links) && m.links.length > 0 ? `
        <div class="sa-msg-links">
          ${m.links.map((lk) => `
            <button type="button" class="sa-msg-link-chip" data-sa-route="${escapeHtml(lk.route)}">
              <i data-lucide="${escapeHtml(lk.icon || "arrow-left")}"></i>
              <span>${escapeHtml(t(lk.label))}</span>
            </button>
          `).join("")}
        </div>
      ` : ""}
      ${Array.isArray(m.actions) && m.actions.length > 0 ? `
        <div class="sa-msg-links">
          ${m.actions.map((ac) => `
            <button type="button" class="sa-msg-link-chip" data-sa-action="${escapeHtml(ac.kind)}" data-sa-book="${escapeHtml(ac.bookId || "")}" data-sa-address="${escapeHtml(ac.addressId || "")}">
              <i data-lucide="${escapeHtml(ac.icon || "check")}"></i>
              <span>${escapeHtml(t(ac.label))}</span>
            </button>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `).join("");

  const busyHtml = AssistantState.busy
    ? `
      <div class="sa-typing-pill" role="status" aria-live="polite">
        <span>${escapeHtml(t(stateInfo.label))}</span>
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
      <span>${escapeHtml(t(item.label))}</span>
    </button>
  `).join("");
}

/* ============================================================================
 * نافذة المحادثة الوحيدة داخل الموقع — تُفتح من صورة الشخصية في الشريط
 * السفلي وتكبر الصورة داخلها. DOM ثابت: يُبنى مرة عند الفتح، وبعدها
 * تُحدَّث الرسائل والحالة والوضعية فقط، فلا اهتزاز ولا فقدان تركيز/تمرير.
 * ========================================================================== */
export function cleanupWidget() {
  AssistantState.widgetOpen = false;
  stopAssistantLife();
  if (widgetController) {
    widgetController.destroy();
    widgetController = null;
  }
}

/* توافق خلفي: لا صفحة مساعد منفصلة بعد اليوم */
export function cleanup() {}

/** فتح/إغلاق المحادثة من صورة الشخصية داخل الشريط السفلي. */
export function toggleAssistantWidget(ctx = {}) {
  if (ctx && (ctx.navigate || ctx.promptLogin)) lastCtx = ctx;
  if (!AssistantState.widgetOpen && !requireRegistered(ctx)) return false;
  AssistantState.widgetOpen = !AssistantState.widgetOpen;
  if (AssistantState.widgetOpen) {
    ensureInitialGreeting();
    AssistantState.visualState = "welcome";
    notifyViews();
    startAssistantLife({ welcome: true });
    trackTimer(() => {
      if (!AssistantState.busy && AssistantState.visualState === "welcome") {
        AssistantState.visualState = "idle";
        notifyViews();
      }
    }, 2600);
    trackTimer(() => document.querySelector("#sa-widget-input")?.focus({ preventScroll: true }), 80);
  } else {
    stopAssistantLife();
    notifyViews();
    trackTimer(() => document.querySelector(".dock-assistant-btn")?.focus({ preventScroll: true }), 40);
  }
  return AssistantState.widgetOpen;
}

export function isAssistantWidgetOpen() { return AssistantState.widgetOpen; }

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
  host.innerHTML = "";

  let renderedPersona = null;
  let renderedMessagesSig = "";

  const buildPanel = () => {
    const meta = getPersonaMeta(AssistantState.persona);
    const st = meta.states[AssistantState.visualState] || meta.states.idle;
    host.innerHTML = `
      <section id="sa-widget-panel" class="sa-panel sa-panel-full sa-chat-page" role="dialog" aria-modal="true" aria-label="محادثة المساعد — ${escapeHtml(meta.name)}">
        <aside class="sa-chat-sidebar" aria-label="سجل المحادثات">
          <div class="sa-sidebar-brand"><b>مساعد صفقات</b><small>وكيلك داخل المتجر</small></div>
          <button type="button" class="sa-sidebar-new" id="sa-sidebar-new"><i data-lucide="message-square-plus"></i><span>محادثة جديدة</span></button>
          <div class="sa-sidebar-group">اليوم</div>
          <button type="button" class="sa-history-item is-current" id="sa-history-current"><i data-lucide="message-circle"></i><span id="sa-history-title">محادثة حالية</span></button>
          <p class="sa-sidebar-note">تُحفظ محادثتك الحالية هنا أثناء جلستك، وتقرأها حتى أثناء صيانة المساعد.</p>
        </aside>
        <div class="sa-chat-main">
        <div class="sa-panel-header">
          <button type="button" class="icon-only-btn sa-sidebar-toggle" id="sa-btn-sidebar" aria-label="إظهار سجل المحادثات" aria-expanded="false"><i data-lucide="panel-right"></i></button>
          <div class="sa-stage-slot">${buildAvatarHtml(AssistantState.persona, { variant: "chat", state: AssistantState.visualState })}</div>
          <div class="sa-persona-meta">
            <h3 id="sa-persona-name">${escapeHtml(t(meta.name))}</h3>
            <span class="sa-persona-role" id="sa-persona-role">${escapeHtml(t(meta.role))}</span>
            <span class="sa-state-caption"><span class="sa-state-dot" aria-hidden="true"></span><span id="sa-state-label">${escapeHtml(t(st.label))}</span></span>
          </div>
          <div class="sa-panel-head-actions">
            <button type="button" class="icon-only-btn" id="sa-btn-reset-chat" aria-label="محادثة جديدة" title="محادثة جديدة">
              <i data-lucide="rotate-ccw"></i>
            </button>
            <button type="button" class="icon-only-btn" id="sa-btn-close-panel" aria-label="إغلاق المحادثة" title="إغلاق">
              <i data-lucide="x"></i>
            </button>
          </div>
        </div>
        <div class="sa-messages" id="sa-widget-messages" role="log" aria-live="polite"></div>
        <div class="sa-maintenance" id="sa-maintenance" hidden role="status">
          <b>المساعد تحت الصيانة مؤقتاً</b>
          <p>لا أستطيع المساعدة الآن، لكن محادثتك وبطاقاتك السابقة مقروءة كما هي. سيعمل المساعد تلقائياً عند عودة الخدمة، والموقع شغال طبيعي.</p>
          <div class="sa-countdown" id="sa-countdown" dir="ltr" aria-label="العد التنازلي لعودة المساعد"></div>
          <small id="sa-maintenance-note"></small>
        </div>
        <form class="sa-input-form" id="sa-widget-form">
          <input type="text" id="sa-widget-input" class="sa-input-field" placeholder="${escapeHtml(t("اسأل"))} ${escapeHtml(t(meta.name))} ${escapeHtml(t("عن كتاب أو اشتراك..."))}" autocomplete="off" aria-label="اكتب سؤالك للمساعد" />
          <button type="submit" class="sa-send-btn" id="sa-send-btn" aria-label="إرسال الرسالة"><i data-lucide="send"></i></button>
        </form>
        <p class="sa-composer-note">لن أنفّذ شراءً أو إلغاءً إلا بعد بطاقة موافقة صريحة منك.</p>
        </div>
      </section>`;
    renderedPersona = AssistantState.persona;
    renderedMessagesSig = "";

    host.querySelector("#sa-btn-sidebar")?.addEventListener("click", (e) => {
      AssistantState.sidebarOpen = !AssistantState.sidebarOpen;
      host.querySelector("#sa-widget-panel")?.classList.toggle("sidebar-open", AssistantState.sidebarOpen);
      e.currentTarget.setAttribute("aria-expanded", String(AssistantState.sidebarOpen));
    });
    host.querySelector("#sa-sidebar-new")?.addEventListener("click", () => host.querySelector("#sa-btn-reset-chat")?.click());
    host.querySelector("#sa-history-current")?.addEventListener("click", () => {
      AssistantState.sidebarOpen = false;
      host.querySelector("#sa-widget-panel")?.classList.remove("sidebar-open");
      host.querySelector("#sa-widget-input")?.focus({ preventScroll: true });
    });
    host.querySelector("#sa-btn-close-panel")?.addEventListener("click", () => {
      AssistantState.widgetOpen = false;
      stopAssistantLife();
      notifyViews();
      trackTimer(() => document.querySelector(".dock-assistant-btn")?.focus({ preventScroll: true }), 40);
    });
    host.querySelector("#sa-btn-reset-chat")?.addEventListener("click", async () => {
      if (AssistantState.messages.length > 1) {
        const ok = await confirmAction({
          title: t("بدء محادثة جديدة"),
          message: t("هل أنت متأكد من مسح المحادثة الحالية وبدء محادثة جديدة؟"),
          confirmText: t("نعم، محادثة جديدة"),
          cancelText: t("تراجع"),
          danger: true
        });
        if (!ok) return;
      }
      const m = getPersonaMeta(AssistantState.persona);
      AssistantState.messages = [{
        id: `m_${Date.now()}`, role: "assistant", text: t(m.shortGreeting),
links: []
      }];
      setVisualState("welcome", 2200);
      startAssistantLife({ welcome: true });
      showToast(t("بدأت محادثة جديدة."), "info", 2000);
    });
    host.querySelector("#sa-widget-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (AssistantState.busy || maintenanceActive()) return;
      const inp = host.querySelector("#sa-widget-input");
      const val = inp?.value || "";
      if (!val.trim()) return;
      if (inp && Store.user) inp.value = "";
      handleUserMessage(val, ctx);
    });
    host.querySelectorAll("[data-sa-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (AssistantState.busy || btn.disabled) return;
        handleUserMessage(btn.getAttribute("data-sa-prompt"), ctx);
      });
    });
    refreshIcons(host);
  };

  const paintWidget = () => {
    if (!host.isConnected) return;
    if (!AssistantState.widgetOpen) {
      if (host.firstChild) host.innerHTML = "";
      renderedPersona = null;
      renderedMessagesSig = "";
      return;
    }
    if (!host.querySelector("#sa-widget-panel")) buildPanel();

    const meta = getPersonaMeta(AssistantState.persona);
    const st = meta.states[AssistantState.visualState] || meta.states.idle;

    if (renderedPersona !== AssistantState.persona) {
      const slot = host.querySelector(".sa-stage-slot");
      if (slot) slot.innerHTML = buildAvatarHtml(AssistantState.persona, { variant: "chat", state: AssistantState.visualState });
      const panel = host.querySelector("#sa-widget-panel");
      panel?.setAttribute("aria-label", `محادثة المساعد — ${meta.name}`);
      const input = host.querySelector("#sa-widget-input");
      if (input) input.placeholder = `${t("اسأل")} ${t(meta.name)} ${t("عن كتاب أو اشتراك...")}`;
      renderedPersona = AssistantState.persona;
      renderedMessagesSig = "";
    }
    const nameEl = host.querySelector("#sa-persona-name");
    if (nameEl && nameEl.textContent !== t(meta.name)) nameEl.textContent = t(meta.name);
    const roleEl = host.querySelector("#sa-persona-role");
    if (roleEl && roleEl.textContent !== t(meta.role)) roleEl.textContent = t(meta.role);
    const labelEl = host.querySelector("#sa-state-label");
    if (labelEl && labelEl.textContent !== t(st.label)) labelEl.textContent = t(st.label);
    const maint = maintenanceActive();
    const maintBox = host.querySelector("#sa-maintenance");
    if (maintBox) {
      maintBox.hidden = !maint;
      const cd = host.querySelector("#sa-countdown");
      const note = host.querySelector("#sa-maintenance-note");
      if (cd) cd.textContent = maint ? countdownText() : "";
      if (note) note.textContent = maint && !countdownText() ? "لا نعرف موعد العودة بدقة بعد." : (maint ? "العودة المتوقعة عند انتهاء العدّاد." : "");
    }
    if (labelEl && maint) labelEl.textContent = t("تحت الصيانة مؤقتاً");
    const histTitle = host.querySelector("#sa-history-title");
    if (histTitle) histTitle.textContent = conversationTitle();
    const inputEl = host.querySelector("#sa-widget-input");
    if (inputEl) { inputEl.disabled = maint; inputEl.placeholder = maint ? "المساعد تحت الصيانة — القراءة متاحة" : `اسأل ${meta.name} عن كتاب أو اشتراك...`; }
    const sendBtn = host.querySelector("#sa-send-btn");
    if (sendBtn) sendBtn.disabled = AssistantState.busy || maint;

    const sig = `${AssistantState.messages.length}:${AssistantState.messages.at(-1)?.id || ""}:${AssistantState.busy ? st.label : ""}`;
    if (sig !== renderedMessagesSig) {
      const msgBox = host.querySelector("#sa-widget-messages");
      if (msgBox) {
        const nearBottom = msgBox.scrollHeight - msgBox.scrollTop - msgBox.clientHeight < 90;
        const prevTop = msgBox.scrollTop;
        msgBox.innerHTML = renderMessagesHtml();
        bindAssistantActions(msgBox, ctx);
        refreshIcons(msgBox);
        msgBox.scrollTop = nearBottom || renderedMessagesSig === "" ? msgBox.scrollHeight : prevTop;
      }
      renderedMessagesSig = sig;
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape" && AssistantState.widgetOpen) {
      AssistantState.widgetOpen = false;
      stopAssistantLife();
      notifyViews();
      trackTimer(() => document.querySelector(".dock-assistant-btn")?.focus({ preventScroll: true }), 40);
    }
  };

  const maintTimer = setInterval(() => { if (AssistantState.widgetOpen && AssistantState.maintenance) paintWidget(); }, 1000);
  document.addEventListener("keydown", onKeyDown);
  listeners.add(paintWidget);
  paintWidget();

  widgetController = {
    setVisible(visible) {
      host.classList.toggle("hidden", !visible);
      if (!visible) stopAssistantLife();
      else if (AssistantState.widgetOpen) startAssistantLife();
    },
    destroy() {
      clearInterval(maintTimer);
      document.removeEventListener("keydown", onKeyDown);
      listeners.delete(paintWidget);
      stopAssistantLife();
      if (listeners.size === 0) clearAllAssistantTimers();
      host.remove();
    }
  };

  return widgetController;
}
