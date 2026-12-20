import {
  auth,
  db,
  doc,
  getDoc,
  loginWithGoogle,
  onAuthStateChanged
} from "./core/firebase-client.js";
import { authorAvatarSrc } from "./core/author-avatar.js";
import {
  applyDynamicBranding,
  Store,
  subscribeStore,
  hydrateFromCache,
  loadInitialCoreData,
  syncUserSession,
  syncBridgeSession,
  getCartTotalCount,
  isVipSubscriber,
  isBookAuthorVerified,
  ensureAllAuthors,
  ensureBundles,
  ensureDistributors,
  feature,
  refreshFeatures
} from "./core/store.js"; /* لا تُضف ?v= لأي import: اختلاف الرابط = نسخة Store ثانية فارغة للواجهات */
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  showToast,
  openModal,
  closeModal,
  confirmAction,
  renderMorphingDock,
  runButtonAction,
  syncBodyScrollLock,
  getSocialMeta
} from "./core/ui.js";

import * as HomeView from "./modules/home-view.js";
import * as CatalogView from "./modules/catalog-view.js";
import * as BookDetail from "./modules/book-detail.js";
import * as AuthorsView from "./modules/authors-view.js";
import * as OffersEvents from "./modules/offers-events.js";
import * as SubscriptionsView from "./modules/subscriptions-view.js";
import * as AccountHub from "./modules/account-hub.js";
import * as ContractsView from "./modules/contracts-view.js";
import { mountAssistantWidget, cleanupWidget, toggleAssistantWidget, isAssistantWidgetOpen } from "./modules/assistant-view.js";
import {
  getSavedPersona,
  getPersonaUpdatedAt,
  savePersona,
  getPersonaMeta,
  getAssistantPrefs,
  saveAssistantPrefs,
  buildAvatarHtml
} from "./modules/assistant-avatars.js";
import { initPhysics } from "./core/physics.js";
import { normalizeSearchText, rankSearchItems, buildSuggestions, buildSmartSuggestions } from "./core/search-logic.js";
import { mountQuoteBar, cleanupQuoteBar, mountHeroQuote, cleanupHeroQuote, LITERARY_QUOTES, readCachedQuotes, refreshQuotes, buildTasteProfile } from "./modules/quote-bar.js";

// 1. إقلاع فوري من التخزين المحلي بصفر انتظار
hydrateFromCache();
initPhysics();

// 2. تسجيل وحيد ونظيف لـ Service Worker لتطبيق الويب PWA وتفعيله بسلاسة (بلا تكرار)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !sessionStorage.getItem("safaqat_sw_reloaded_v34")) {
        sessionStorage.setItem("safaqat_sw_reloaded_v34", "1");
        window.location.reload();
      }
    });
    navigator.serviceWorker.register("./sw.js?v=20261221aq2", { updateViaCache: "none" }).then((reg) => {
      reg.update().catch(() => {});
      if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      reg.addEventListener("updatefound", () => {
        const nextWorker = reg.installing;
        if (!nextWorker) return;
        nextWorker.addEventListener("statechange", () => {
          if (nextWorker.state === "installed" && navigator.serviceWorker.controller) {
            nextWorker.postMessage({ type: "SKIP_WAITING" });
          }
        });
      });
    }).catch(() => {});
  });
}

// 3. نظام تبديل المظهر (فاتح ورقي افتراضي للمتجر / داكن دافئ اختياري)
const STORE_THEME_KEY = "safaqat_store_theme_v1";
function syncThemeToggleIcon(theme) {
  const btn = document.getElementById("btn-store-theme");
  const icon = document.getElementById("store-theme-icon");
  const isDark = theme === "dark";
  if (btn) {
    btn.setAttribute("aria-label", isDark ? "التبديل إلى الوضع الفاتح الورقي" : "التبديل إلى الوضع الداكن الدافئ");
    btn.setAttribute("title", isDark ? "وضع فاتح ورقي" : "وضع داكن دافئ");
    btn.setAttribute("aria-pressed", String(isDark));
  }
  if (icon) {
    const next = document.createElement("i");
    next.id = "store-theme-icon";
    next.setAttribute("data-lucide", isDark ? "sun" : "moon");
    icon.replaceWith(next);
    if (btn) refreshIcons(btn);
  }
}
function setStoreTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  const root = document.documentElement;
  root.setAttribute("data-sfq-surface", "store");
  root.setAttribute("data-sfq-theme", next);
  try { localStorage.setItem(STORE_THEME_KEY, next); } catch (_) {}
  applyDynamicBranding();
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const brand = root.style.getPropertyValue("--brand-500").trim() || "#C4324B";
    metaTheme.setAttribute("content", next === "dark" ? "#140E10" : brand);
  }
  syncThemeToggleIcon(next);
}
window.SafaqatSetStoreTheme = setStoreTheme;
syncThemeToggleIcon(document.documentElement.getAttribute("data-sfq-theme") === "dark" ? "dark" : "light");

let deferredPwaPrompt = null;
const isStandaloneMode =
  window.matchMedia?.("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;
const isIosDevice = /iphone|ipad|ipod/i.test(navigator.userAgent);

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPwaPrompt = e;
  if (!isStandaloneMode && !sessionStorage.getItem("safaqat_store_pwa_dismissed")) {
    document.getElementById("pwa-nudge-wrap")?.classList.remove("hidden");
  }
});

window.addEventListener("appinstalled", () => {
  deferredPwaPrompt = null;
  document.getElementById("pwa-nudge-wrap")?.classList.add("hidden");
  showToast("تم تثبيت متجر صفقات كتابية كتطبيق على جهازك بنجاح.", "success");
});

let nudgeDismissed = false;
let currentRouteKey = "home";
let lastNonSearchRoute = "home";
let storeHistoryDepth = 0;
let routeRenderSeq = 0;
let prevCartCount = getCartTotalCount();
let lastSyncedUid = undefined;

const els = {
  maintScreen: document.getElementById("maintenance-screen"),
  maintMessage: document.getElementById("maintenance-message"),
  storeShell: document.getElementById("store-shell"),
  announcementBar: document.getElementById("announcement-bar"),
  announcementLink: document.getElementById("announcement-link"),
  announcementText: document.getElementById("announcement-text"),
  bannerLogoLink: document.getElementById("banner-logo-link"),
  bannerLogoImg: document.getElementById("banner-logo-img"),
  bannerLogoFallback: document.getElementById("banner-logo-fallback"),
  headerUserAvatar: document.getElementById("header-user-avatar"),
  headerUserIcon: document.getElementById("header-user-icon"),
  headerVipRing: document.getElementById("header-vip-ring"),
  headerVipCrown: document.getElementById("header-vip-crown"),
  headerCartBadge: document.getElementById("header-cart-badge"),
  pwaNudgeWrap: document.getElementById("pwa-nudge-wrap"),
  pwaNudgeText: document.getElementById("pwa-nudge-text"),
  cartNudgeWrap: document.getElementById("cart-nudge-wrap"),
  cartNudgeText: document.getElementById("cart-nudge-text"),
  storeView: document.getElementById("store-view"),
  devCreditWrap: document.getElementById("dev-credit-wrap"),
  footerSiteName: document.getElementById("footer-site-name"),
  footerCopy: document.getElementById("footer-copy"),
  footerSocials: document.getElementById("footer-socials"),
  searchPage: document.getElementById("search-page"),
  searchInput: document.getElementById("smart-global-search"),
  searchResults: document.getElementById("smart-global-results")
};

/* ============================================================================
 * المساعدة مي/راوي + المقولات: تركيب بعد الإقلاع بمفاتيح إيقاف فوري
 * assistant.mai / assistant.quotes من GET /features (R2 الجسر، مصدر
 * الكنترول لكل المفاتيح العامة) مع تحقق دوري كل 20 ثانية فينعكس أي
 * إخفاء من الكنترول فوراً دون إعادة تحميل.
 * الرئيسية: الاقتباس داخل الهيرو مكان الوصف المخفي؛ بقية الصفحات: الشريط
 * النحيف تحت البنر. لا شريط تحت البنر في الرئيسية.
 * ========================================================================== */
let assistantMaiOn = true;
let assistantPrefs = getAssistantPrefs(); // تفضيلات المستخدم من إعدادات حسابه فقط
let assistantQuotesOn = true;
let assistantBooted = false;
let assistantWidgetMounted = false;
/* اقتباسات: كاش محلي فوراً (يعمل دون اتصال) ثم تحديث دفعات سحابية دورياً */
const cachedQuotes = readCachedQuotes();
let mergedQuotes = cachedQuotes.quotes;
let quotesRotationSeconds = cachedQuotes.rotationSeconds;
let quotesRefreshTimer = null;
function quoteTaste() {
  /* ذوق محلي فقط: فئات/وسوم مفضلتك وسلتك — لا يغادر الجهاز أبداً */
  try { return buildTasteProfile({ books: Store.books, favorites: Store.favorites, cart: Store.cart }); }
  catch (_) { return null; }
}
function quoteMountOptions() {
  return { quotes: mergedQuotes, rotationSeconds: quotesRotationSeconds, taste: quoteTaste() };
}
let mountedQuoteMode = null;
let mountedQuoteHost = null;
let featurePollTimer = null;
let authResolved = false; // تُضبط عند أول onAuthStateChanged حتى لا يُحجب المسجل قبل معرفة جلسته

function isRegisteredUser() {
  return Boolean(Store.user?.uid || auth?.currentUser?.uid);
}

function promptAssistantLogin() {
  promptLogin("المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أو أنشئ حسابك عشان تتحدث مع مي أو راوي وتستفيد من مساعدتك الشخصية.");
}

function maiEnabled() { return assistantBooted ? assistantMaiOn : feature("assistant.mai"); }
/* إظهار المساعد كلياً: مفتاح الدار assistant.mai + تفضيل المستخدم في حسابه (إخفاؤه يخفي صورة الشريط والمحادثة معاً) */
let assistantAccessAllowed = null;
function localAssistantAccess() {
  if (!feature("assistant.surface.store")) return false;
  if (!isRegisteredUser()) return feature("assistant.audience.public");
  return feature("assistant.audience.accounts") || feature("assistant.audience.authors") || feature("assistant.audience.employees");
}
async function refreshAssistantAccess() {
  try {
    const { fetchAssistantAccess } = await import("./core/bridge-client.js");
    assistantAccessAllowed = await fetchAssistantAccess("store");
  } catch (_) { assistantAccessAllowed = localAssistantAccess(); }
  window.__assistantAccessAllowed = assistantAccessAllowed;
  applyAssistantVisibility();
  if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
}
function assistantVisible() { return maiEnabled() && assistantPrefs.visible && (assistantAccessAllowed ?? localAssistantAccess()); }
function quotesEnabled() { return assistantBooted ? assistantQuotesOn : feature("assistant.quotes"); }

/* فتح المحادثة من صورة الشخصية في الشريط السفلي — بوابة المسجلين ثابتة */
function openAssistant() {
  if (!assistantVisible()) return;
  if (!isRegisteredUser()) {
    promptAssistantLogin();
    return;
  }
  if (!assistantWidgetMounted) {
    mountAssistantWidget(assistantCtx());
    assistantWidgetMounted = true;
  }
  toggleAssistantWidget(assistantCtx());
}

const ASSISTANT_ROUTE_LABELS = {
  home: "الرئيسية", catalog: "المكتبة", authors: "المؤلفون", offers: "العروض", bundle: "باكج كتب",
  events: "الفعاليات", distribution: "نقاط التوزيع", subscriptions: "باقات الاشتراك",
  account: "حسابك", "account/cart": "سلة المشتريات", "account/orders": "طلباتك",
  assistant: "محادثة المساعد"
};
function assistantRouteLabel(route) {
  const clean = String(route || "home").replace(/^#?\/?/, "").split("?")[0];
  if (ASSISTANT_ROUTE_LABELS[clean]) return ASSISTANT_ROUTE_LABELS[clean];
  if (clean.startsWith("book/")) return "صفحة الكتاب";
  if (clean.startsWith("author/")) return "صفحة المؤلف";
  if (clean.startsWith("account/")) return "حسابك";
  return "وجهتك";
}

/* تنقّل داخلي من المحادثة: فوري ومباشر بلا مرافقة وبلا أي حركة فوق الشريط */
function assistantCtx() {
  return { navigate, promptLogin };
}

function applyAssistantVisibility() {
  if (!assistantBooted) return;
  if (assistantVisible()) {
    if (!assistantWidgetMounted) {
      mountAssistantWidget(assistantCtx());
      assistantWidgetMounted = true;
    }
  } else if (assistantWidgetMounted) {
    cleanupWidget();
    assistantWidgetMounted = false;
  }
}

function syncQuotePlacement(page, force = false) {
  const root = document.getElementById("quote-bar-root");
  const heroHost = document.getElementById("hero-quote-root");
  const subtitle = document.getElementById("hero-subtitle");
  if (!quotesEnabled()) {
    cleanupQuoteBar();
    cleanupHeroQuote();
    mountedQuoteMode = null;
    mountedQuoteHost = null;
    root?.classList.add("hidden");
    subtitle?.classList.remove("hidden");
    return;
  }
  if (page === "home") {
    cleanupQuoteBar();
    root?.classList.add("hidden");
    if (!heroHost) { cleanupHeroQuote(); mountedQuoteMode = null; mountedQuoteHost = null; return; }
    subtitle?.classList.add("hidden");
    if (force || mountedQuoteMode !== "hero" || mountedQuoteHost !== heroHost) {
      mountHeroQuote(heroHost, quoteMountOptions());
      mountedQuoteMode = "hero";
      mountedQuoteHost = heroHost;
    }
    return;
  }
  cleanupHeroQuote();
  if (!root) return;
  root.classList.remove("hidden");
  if (force || mountedQuoteMode !== "bar" || mountedQuoteHost !== root) {
    mountQuoteBar(root, quoteMountOptions());
    mountedQuoteMode = "bar";
    mountedQuoteHost = root;
  }
}

async function loadVerifiedQuotes() {
  const result = await refreshQuotes();
  mergedQuotes = result.quotes;
  quotesRotationSeconds = result.rotationSeconds;
  if (result.changed) {
    syncQuotePlacement(parseCurrentRoute().page === "assistant" ? "home" : parseCurrentRoute().page, true);
  }
  /* تحديث دفعات سحابية: كل 10 دقائق وعند عودة الاتصال، دون إزعاج التدوير
     إن لم يتغير شيء (changed=false فلا إعادة تركيب). */
  if (!quotesRefreshTimer) {
    quotesRefreshTimer = setInterval(() => { if (!document.hidden) loadVerifiedQuotes(); }, 10 * 60 * 1000);
    window.addEventListener("online", () => loadVerifiedQuotes());
  }
}

async function pollFeatures() {
  const { ok, changed, changedKeys } = await refreshFeatures();
  if (!ok || !changed) return;
  if (changedKeys.some((k) => k.startsWith("assistant."))) refreshAssistantAccess();
  const nextMai = feature("assistant.mai");
  const nextQuotes = feature("assistant.quotes");
  if (nextMai !== assistantMaiOn) {
    assistantMaiOn = nextMai;
    applyAssistantVisibility();
  }
  if (nextQuotes !== assistantQuotesOn) {
    assistantQuotesOn = nextQuotes;
    const page = parseCurrentRoute().page;
    syncQuotePlacement(page === "assistant" ? "home" : page, true);
  }
  applySiteChrome();
  if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
  /* إخفاءات أقسام الكنترول تنعكس فوراً بإعادة رسم الصفحة، إلا أثناء
     كتابة/نافذة مفتوحة حتى لا يضيع ما بيد المستخدم */
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
  const modalOpen = document.body.classList.contains("modal-open");
  const onlyAssistant = changedKeys.every((k) => k.startsWith("assistant."));
  if (!onlyAssistant && !typing && !modalOpen) renderRoute();
}

/* تفضيلات المساعد المحفوظة في حساب المستخدم تتغلب على المحلية عند تسجيل الدخول */
async function loadRemoteAssistantPrefs(uid) {
  try {
    const snap = await getDoc(doc(db, "users", uid));
    const remote = snap.exists() ? snap.data()?.assistantPrefs : null;
    if (!remote || typeof remote !== "object") return;
    const remoteAt=Number(remote.personaUpdatedAt||remote.updatedAt||0);
    if ((remote.persona === "mai" || remote.persona === "rawi") && remoteAt >= getPersonaUpdatedAt()) { savePersona(remote.persona, remoteAt||Date.now()); window.dispatchEvent(new CustomEvent("safaqat:assistant-persona",{detail:{persona:remote.persona}})); }
    assistantPrefs = saveAssistantPrefs(remote);
    syncBridgeSession();
    applyAssistantVisibility();
    if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
  } catch (_) {}
}

const FEATURE_POLL_INTERVAL_MS = 120000;
let lastFeaturePollAt = 0;

function startAssistantSystems() {
  assistantMaiOn = feature("assistant.mai");
  assistantQuotesOn = feature("assistant.quotes");
  assistantBooted = true;
  refreshAssistantAccess();
  applyAssistantVisibility();
  syncQuotePlacement(parseCurrentRoute().page === "assistant" ? "home" : parseCurrentRoute().page, true);
  loadVerifiedQuotes();
  lastFeaturePollAt = Date.now();
  if (featurePollTimer) clearInterval(featurePollTimer);
  featurePollTimer = setInterval(() => {
    if (document.hidden) return; // لا استطلاع للميزات في التبويبات الخلفية
    lastFeaturePollAt = Date.now();
    pollFeatures();
  }, FEATURE_POLL_INTERVAL_MS);
  if (!window.__safaqatFeatureVisBound) {
    window.__safaqatFeatureVisBound = true;
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && Date.now() - lastFeaturePollAt >= 60000) {
        lastFeaturePollAt = Date.now();
        pollFeatures();
      }
    });
  }
}

/**
 * تحويل مسار داخلي إلى رابط نظيف قابل للفهرسة (?p=book&id=...)
 */
function buildCleanUrl(path) {
  const clean = String(path || "home").replace(/^#?\/?/, "");
  const [routePart, qsPart] = clean.split("?");
  const segs = routePart.split("/").filter(Boolean);
  const page = segs[0] || "home";
  const id = segs[1] || "";

  const params = new URLSearchParams(qsPart || "");
  if (page !== "home") params.set("p", page);
  if (id) params.set("id", id);

  const queryStr = params.toString();
  return queryStr ? `${window.location.pathname}?${queryStr}` : window.location.pathname;
}

function navigate(path) {
  const nextUrl = buildCleanUrl(path);
  const currentUrl = window.location.pathname + window.location.search;
  if (nextUrl !== currentUrl) {
    const curPage = parseCurrentRoute().page;
    if (curPage !== "search") {
      const curParams = new URLSearchParams(window.location.search);
      const curId = curParams.get("id");
      curParams.delete("p");
      curParams.delete("id");
      const curQs = curParams.toString();
      lastNonSearchRoute = `${curPage}${curId ? `/${encodeURIComponent(curId)}` : ""}${curQs ? `?${curQs}` : ""}`;
    }
    window.history.pushState({}, "", nextUrl);
    storeHistoryDepth += 1;
  }
  renderRoute();
}

function parseCurrentRoute() {
  if (window.location.hash && window.location.hash.startsWith("#/")) {
    const raw = window.location.hash.slice(2);
    const [rPart, qPart] = raw.split("?");
    const segs = rPart.split("/").filter(Boolean);
    const params = new URLSearchParams(qPart || "");
    return {
      page: segs[0] || "home",
      id: segs[1] ? decodeURIComponent(segs[1]) : (params.get("id") || ""),
      params
    };
  }

  const params = new URLSearchParams(window.location.search);
  return {
    page: params.get("p") || "home",
    id: params.get("id") || "",
    params
  };
}

function promptLogin(reasonText = "سجّل دخولك بجوجل عشان تستفيد من كل المزايا السحابية.") {
  openModal({
    title: "تسجيل الدخول أو إنشاء حساب",
    icon: "user-round",
    bodyHtml: `
      <div style="display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);">
        <i data-lucide="shield-check" style="width:20px;height:20px;color:var(--brand-500);flex-shrink:0;margin-top:2px;"></i>
        <p class="text-muted" style="font-size:0.9rem;line-height:1.7;">${escapeHtml(reasonText)}</p>
      </div>
      <button type="button" id="btn-modal-google-signin" class="btn btn-primary btn-lg btn-block">
        <i data-lucide="log-in"></i><span>المتابعة عبر حساب Google</span>
      </button>
    `
  });

  const signBtn = document.getElementById("btn-modal-google-signin");
  if (signBtn) {
    signBtn.onclick = () =>
      runButtonAction(
        signBtn,
        async () => {
          try {
            await loginWithGoogle();
            closeModal();
            showToast("أهلاً بك! تم تسجيل الدخول بنجاح.", "success");
            return true;
          } catch (err) {
            showToast(err?.message || "تعذر إتمام الدخول حالياً.", "danger");
            return false;
          }
        },
        { loadingText: "جاري فتح نافذة Google...", doneText: "تم الدخول", restoreAfter: false }
      );
  }
}

/* هيكل صادق عند غياب محتوى مضبوط في الإعدادات: بلا أسعار أو مدد مختلقة،
 * والتفاصيل الحية في صفحات السياسات الثابتة المرتبطة من التذييل. */
const OFFICIAL_PAGE_FALLBACKS = {
  shipping: "عند إتمام طلب كتاب ورقي تختار الدولة والمحافظة/المنطقة والمدينة، فيعرض المتجر سعر الشحن ومدة التوصيل التقديرية من إعدادات الدار قبل اعتماد الطلب، ويظهران في السلة والطلب والفاتورة. الطلب متاح من أي منطقة في العالم؛ إن لم يكن سعر شحن منطقتك مضبوطاً أتمم طلبك وسيُؤكَّد السعر معك من الدار قبل الشحن. التفاصيل ومناطق التوصيل المضبوطة حالياً في صفحة الشحن المرتبطة من تذييل المتجر.",
  returns: "إن وصلك كتاب ورقي تالف أو مختلف عن طلبك، تواصل مع الدار فور الاستلام برقم الفاتورة وصور توضح الحالة، وستتحقق الإدارة وترد عليك بالحل المتاح. لا ترسل أي منتج قبل تأكيد الإدارة لعنوان الإرجاع وطريقته. التفاصيل في صفحة الإرجاع والاستبدال المرتبطة من تذييل المتجر.",
  terms: "الشراء بحساب مسجل وبريد موثّق فقط. الأسعار والخصومات والشحن والإجمالي تُعتمد من أنظمة الدار عند إصدار الطلب وتظهر في فاتورتك، وسعر الشحن ومدته التقديرية يظهران قبل الاعتماد بحسب منطقتك. التفاصيل في صفحة الشروط المرتبطة من تذييل المتجر.",
  privacy: "تفاصيل البيانات التي نجمعها ولماذا وحقوقك فيها في صفحة الخصوصية المرتبطة من تذييل المتجر."
};

async function openOfficialPage(pageId) {
  const metaMap = {
    about: { title: "عن الدار والمنصة", icon: "info" },
    privacy: { title: "سياسة الخصوصية", icon: "shield-check" },
    terms: { title: "شروط الاستخدام", icon: "file-text" },
    shipping: { title: "سياسة الشحن", icon: "truck" },
    returns: { title: "سياسة الإرجاع والاستبدال", icon: "rotate-ccw" }
  };
  const meta = metaMap[pageId] || { title: "صفحة رسمية", icon: "file-text" };

  openModal({
    title: meta.title,
    icon: meta.icon,
    size: "lg",
    bodyHtml: `
      <div style="display:flex;align-items:center;justify-content:center;gap:10px;padding:28px 10px;color:var(--text-muted);">
        <span class="btn-spinner"></span>
        <span>جاري تحميل المحتوى...</span>
      </div>
    `
  });

  const snap = await getDoc(doc(db, "pages", pageId)).catch(() => null);
  const data = snap?.exists() ? snap.data() : null;

  openModal({
    title: data?.title || meta.title,
    icon: meta.icon,
    size: "lg",
    bodyHtml: `
      <div style="white-space:pre-line;line-height:1.95;color:var(--text-secondary);font-size:0.94rem;">
        ${escapeHtml(data?.content || OFFICIAL_PAGE_FALLBACKS[pageId] || "جاري تحديث محتوى هذه الصفحة من إدارة الدار.")}
      </div>
    `
  });
}

function openIosPwaGuideModal() {
  openModal({
    title: "تثبيت المتجر على شاشة iPhone",
    icon: "smartphone",
    bodyHtml: `
      <p class="text-muted" style="font-size:0.9rem;">لتثبيت متجر <strong>${escapeHtml(Store.labels.siteName || "صفقات كتابية")}</strong> كتطبيق سريع على شاشتك الرئيسية:</p>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div class="detail-meta-item" style="padding:11px 13px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);">
          <i data-lucide="share"></i>
          <div><small>الخطوة الأولى</small><strong>اضغط على أيقونة المشاركة في أسفل متصفح Safari</strong></div>
        </div>
        <div class="detail-meta-item" style="padding:11px 13px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);">
          <i data-lucide="plus-square"></i>
          <div><small>الخطوة الثانية</small><strong>اختر «إضافة إلى الشاشة الرئيسية» ثم اضغط «إضافة»</strong></div>
        </div>
      </div>
    `
  });
}

function applySiteChrome() {
  const s = Store.settings;
  const b = Store.branding;
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const currentYear = new Date().getFullYear();

  // الشعار: يُحمَّل مسبقاً في index.html بأبعاد ثابتة، وأي شعار مخصص من
  // الإعدادات لا يحل محله إلا بعد اكتمال تحميله خارج الشاشة — بلا فراغ
  // وبلا وميض وبلا قفز تخطيط مهما تأخرت الإعدادات أو الشبكة.
  const logoSrc = safeUrl(b.logoUrl);
  els.bannerLogoImg.alt = siteName;
  els.bannerLogoFallback.textContent = siteName;
  if (!els.bannerLogoImg.dataset.logoBound) {
    els.bannerLogoImg.dataset.logoBound = "1";
    els.bannerLogoImg.addEventListener("error", () => {
      if (els.bannerLogoImg.dataset.logoReady !== "1") {
        els.bannerLogoImg.classList.add("hidden");
        els.bannerLogoFallback.classList.remove("hidden");
      }
    });
    els.bannerLogoImg.addEventListener("load", () => {
      els.bannerLogoImg.dataset.logoReady = "1";
      els.bannerLogoImg.classList.remove("hidden");
      els.bannerLogoFallback.classList.add("hidden");
    });
    if (els.bannerLogoImg.complete && els.bannerLogoImg.naturalWidth > 0) {
      els.bannerLogoImg.dataset.logoReady = "1";
    }
  }
  if (!logoSrc) { els.bannerLogoImg.classList.add("hidden"); els.bannerLogoFallback.classList.remove("hidden"); } else if (els.bannerLogoImg.getAttribute("src") !== logoSrc && els.bannerLogoImg.dataset.logoPending !== logoSrc) {
    els.bannerLogoImg.dataset.logoPending = logoSrc;
    const preload = new Image();
    preload.fetchPriority = "high";
    preload.onload = () => {
      if (els.bannerLogoImg.dataset.logoPending !== logoSrc) return;
      delete els.bannerLogoImg.dataset.logoPending;
      els.bannerLogoImg.src = logoSrc;
    };
    preload.onerror = () => {
      if (els.bannerLogoImg.dataset.logoPending === logoSrc) delete els.bannerLogoImg.dataset.logoPending;
    };
    preload.src = logoSrc;
  }

  // شريط الإعلانات العلوي
  if (s.announcementBar?.enabled && s.announcementBar?.text) {
    els.announcementText.textContent = s.announcementBar.text;
    const annUrl = String(s.announcementBar.linkUrl || "");
    const safeAnnUrl = safeUrl(annUrl) || (/^\?p=[a-z-]+/.test(annUrl) ? annUrl : buildCleanUrl("offers"));
    els.announcementLink.href = safeAnnUrl;
    if (safeUrl(annUrl)) {
      els.announcementLink.target = "_blank";
      els.announcementLink.rel = "noopener";
    } else {
      els.announcementLink.removeAttribute("target");
      els.announcementLink.removeAttribute("rel");
    }
    els.announcementBar.classList.remove("hidden");
  } else {
    els.announcementBar.classList.add("hidden");
  }

  // بطاقة المطور القابلة للنقر فوق سطر الحقوق
  const dev = b.developerCredit || {};
  if (dev.enabled && dev.name) {
    const devUrl = safeUrl(dev.url);
    const attrs = devUrl ? `href="${escapeHtml(devUrl)}" target="_blank" rel="noopener"` : "";
    const tag = devUrl ? "a" : "div";
    els.devCreditWrap.innerHTML = `
      <${tag} ${attrs} class="dev-credit-pill">
        <i data-lucide="code-2"></i>
        <span>${escapeHtml(dev.prefix || "تطوير")}</span>
        <strong>${escapeHtml(dev.name)}</strong>
        ${dev.url ? `<i data-lucide="arrow-up-left"></i>` : ""}
      </${tag}>
    `;
    els.devCreditWrap.classList.remove("hidden");
    refreshIcons(els.devCreditWrap);
  } else {
    els.devCreditWrap.classList.add("hidden");
  }

  // سنة الحقوق المتجددة تلقائياً كل عام
  els.footerSiteName.textContent = siteName;
  els.footerCopy.textContent = `© ${currentYear} جميع الحقوق محفوظة لـ ${siteName}`;

  // رابط التعاقدات في التذييل يظهر فقط عند تفعيل مفتاحها من الكنترول
  document.getElementById("footer-contracts-link")?.classList.toggle("hidden", !feature("contracts.tab"));
  document.getElementById("footer-app-link")?.classList.toggle("hidden", !feature("app.landing"));

  // أيقونات التواصل الاجتماعي الأصلية (بما فيها TikTok وX بدقة SVG)
  const socials = Object.entries(s.socialLinks || {}).filter(([, url]) => Boolean(safeUrl(url)));
  els.footerSocials.innerHTML = socials.map(([k, url]) => {
    const meta = getSocialMeta(k);
    return `
      <a href="${escapeHtml(safeUrl(url))}" target="_blank" rel="noopener" class="icon-only-btn" aria-label="${escapeHtml(meta.label)}" title="${escapeHtml(meta.label)}">
        ${meta.iconHtml}
      </a>
    `;
  }).join("");
  refreshIcons(els.footerSocials);

  // إظهار اقتراح التثبيت لمستخدمي iOS Safari بلطف إذا لم يكن مثبتاً
  if (isIosDevice && !isStandaloneMode && !sessionStorage.getItem("safaqat_store_pwa_dismissed") && els.pwaNudgeWrap) {
    if (els.pwaNudgeText) {
      els.pwaNudgeText.innerHTML = `أضف متجر <strong>${escapeHtml(siteName)}</strong> إلى شاشتك الرئيسية كتطبيق سريع في ثوانٍ.`;
    }
    els.pwaNudgeWrap.classList.remove("hidden");
  }

  syncHeaderAccountUI();
}

let lastDockRender = null;

function renderDockWithAssistant(items, opts = {}) {
  lastDockRender = { items, opts };
  const withAssistant = assistantVisible()
    ? [...items, {
        id: "assistant",
        label: `محادثة المساعد ${getPersonaMeta(getSavedPersona()).name}`,
        className: "dock-assistant-btn",
        avatarHtml: buildAvatarHtml(getSavedPersona(), { variant: "dock" }),        noActive: true,
        onClick: openAssistant
      }]
    : items;
  renderMorphingDock(withAssistant, opts);
}

window.addEventListener("safaqat:assistant-persona", () => {
  if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
  syncBridgeSession();
});
window.addEventListener("storage",(e)=>{
 if(e.key==="safaqat_assistant_persona_v1"&&(e.newValue==="mai"||e.newValue==="rawi")){window.dispatchEvent(new CustomEvent("safaqat:assistant-persona",{detail:{persona:e.newValue}}));}
 if(e.key==="safaqat_assistant_prefs_v1"){try{assistantPrefs=saveAssistantPrefs(JSON.parse(e.newValue||"{}"))}catch(_){}applyAssistantVisibility();if(lastDockRender)renderDockWithAssistant(lastDockRender.items,lastDockRender.opts);}
 if(e.key==="safaqat_guest_cart_v2"&&!Store.user){try{Store.cart=JSON.parse(e.newValue||"[]")}catch(_){}syncHeaderAccountUI();}
});

try{const bc=new BroadcastChannel("safaqat-assistant");bc.onmessage=(e)=>{const d=e.data||{};if(d.type==="persona"&&(d.persona==="mai"||d.persona==="rawi"))window.dispatchEvent(new CustomEvent("safaqat:assistant-persona",{detail:{persona:d.persona}}));if(d.type==="prefs"){assistantPrefs=saveAssistantPrefs(d.prefs||{});applyAssistantVisibility();if(lastDockRender)renderDockWithAssistant(lastDockRender.items,lastDockRender.opts);}};}catch(_){}
/* تفضيلات المساعد من إعدادات الحساب فقط: تُطبَّق فوراً على صورة الشريط والمحادثة */
window.addEventListener("safaqat:assistant-prefs", (e) => {
  assistantPrefs = saveAssistantPrefs(e?.detail || {});
  applyAssistantVisibility();
  if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
});

function restoreMainDock() {
  const items = [
    { id: "home", icon: "home", label: "الرئيسية", visible: true },
    { id: "catalog", icon: "book-open", label: Store.labels.booksSection, visible: true },
    { id: "authors", icon: "feather", label: Store.labels.authorsSection, visible: feature("store.section.authors") },
    { id: "offers", icon: "gift", label: Store.labels.offersSection, visible: feature("store.section.offers") },
    { id: "events", icon: "calendar-days", label: Store.labels.eventsSection, visible: feature("store.section.events") },
    { id: "distribution", icon: "map-pin", label: Store.labels.distributionSection, visible: feature("store.section.distribution") }
  ]
    .filter((i) => i.visible)
    .slice(0, 6)
    .map((i) => ({ ...i, onClick: () => navigate(i.id) }));

  renderDockWithAssistant(items, { activeId: currentRouteKey, mode: "main" });
}

function setContextualDock(items) {
  renderDockWithAssistant(items, { mode: "contextual" });
}

function syncHeaderAccountUI() {
  const count = getCartTotalCount();
  if (count > 0) {
    els.headerCartBadge.textContent = count > 99 ? "99+" : String(count);
    els.headerCartBadge.classList.remove("hidden");
    if (count > prevCartCount) {
      els.headerCartBadge.classList.remove("bump");
      void els.headerCartBadge.offsetWidth;
      els.headerCartBadge.classList.add("bump");
    }
  } else {
    els.headerCartBadge.classList.add("hidden");
  }
  prevCartCount = count;

  const headerIcon=document.getElementById("header-user-icon")||els.headerUserIcon;
  const googlePhoto = safeUrl(Store.userProfile?.avatarUrl || Store.userProfile?.photoURL || Store.user?.photoURL || Store.user?.providerData?.find((p) => p?.photoURL)?.photoURL || "");
  if (googlePhoto) {
    els.headerUserAvatar.referrerPolicy = "no-referrer";
    els.headerUserAvatar.onload = () => { els.headerUserAvatar.classList.remove("hidden"); headerIcon?.classList.add("hidden"); };
    els.headerUserAvatar.onerror = () => { els.headerUserAvatar.classList.add("hidden"); headerIcon?.classList.remove("hidden"); };
    if (els.headerUserAvatar.getAttribute("src") !== googlePhoto) els.headerUserAvatar.src = googlePhoto;
    else if (els.headerUserAvatar.complete && els.headerUserAvatar.naturalWidth > 0) els.headerUserAvatar.onload();
  } else {
    els.headerUserAvatar.classList.add("hidden");
    headerIcon?.classList.remove("hidden");
  }

  els.headerVipRing?.classList.toggle("hidden", !isVipSubscriber());
  els.headerVipCrown?.classList.toggle("hidden", !isVipSubscriber());

  const showNudge = count > 0 && !nudgeDismissed && currentRouteKey !== "account";
  els.cartNudgeWrap.classList.toggle("hidden", !showNudge);
  if (showNudge) {
    els.cartNudgeText.textContent = `عندك (${count}) منتج مستنيك في السلة — كمّل طلبك دلوقتي قبل ما تخلص النسخ.`;
  }
}

/* ============================================================================
 * صفحة البحث الكاملة المستقلة (كتب، مؤلفون، هاشتاجات، باقات، باكجات، تعاقدات ومكتبات)
 * ========================================================================== */

const RECENT_SEARCHES_KEY = "safaqat_recent_searches";
const SEARCH_PAGE_STEP = 24;
const VALID_SEARCH_FILTERS = new Set(["all", "book", "author", "bundle", "package", "contract", "distributor", "tag"]);
const VALID_SEARCH_SORTS = new Set(["relevance", "title", "title-desc", "price-asc", "price-desc", "rating"]);
const VALID_BOOK_FORMATS = new Set(["all", "paper", "ebook"]);

const searchState = {
  filter: "all",
  sort: "relevance",
  format: "all",
  freeOnly: false,
  verifiedOnly: false,
  limit: SEARCH_PAGE_STEP
};

function readRecentSearches() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    const out = [];
    for (const entry of parsed) {
      const val = String(entry || "").trim().replace(/\s+/g, " ");
      const key = normalizeSearchText(val);
      if (key.length < 2 || seen.has(key)) continue;
      seen.add(key);
      out.push(val);
      if (out.length >= 8) break;
    }
    return out;
  } catch (_) {
    return [];
  }
}

function saveRecentSearch(rawQuery) {
  const clean = String(rawQuery || "").trim().replace(/\s+/g, " ");
  const key = normalizeSearchText(clean);
  if (key.length < 2) return;
  try {
    const next = [clean, ...readRecentSearches().filter((x) => normalizeSearchText(x) !== key)].slice(0, 8);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch (_) {}
}

function removeRecentSearch(rawQuery) {
  const key = normalizeSearchText(rawQuery);
  try {
    const next = readRecentSearches().filter((x) => normalizeSearchText(x) !== key);
    if (next.length) localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    else localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch (_) {}
}

function buildSearchQueryString() {
  const params = new URLSearchParams();
  params.set("p", "search");
  const q = els.searchInput?.value.trim() || "";
  if (q) params.set("q", q);
  if (searchState.filter !== "all") params.set("type", searchState.filter);
  if (searchState.sort !== "relevance") params.set("sort", searchState.sort);
  if (searchState.format !== "all") params.set("fmt", searchState.format);
  if (searchState.freeOnly) params.set("free", "1");
  if (searchState.verifiedOnly) params.set("verified", "1");
  return `?${params.toString()}`;
}

function syncSearchUrl() {
  if (parseCurrentRoute().page !== "search") return;
  const next = `${location.pathname}${buildSearchQueryString()}`;
  const cur = `${location.pathname}${location.search}`;
  if (next !== cur) history.replaceState({}, "", next);
}

function isSearchStateModified() {
  return (
    searchState.filter !== "all" ||
    searchState.sort !== "relevance" ||
    searchState.format !== "all" ||
    searchState.freeOnly ||
    searchState.verifiedOnly
  );
}

function syncSearchControlsUI(counts = null, showBookTools = false) {
  const hasSubs = feature("store.subscriptions");
  const hasContracts = feature("contracts.tab");
  const labels = {
    all: "الكل",
    book: "الكتب",
    author: "المؤلفون",
    bundle: "العروض والباكجات",
    package: "الباقات",
    contract: "التعاقدات",
    distributor: "نقاط التوزيع",
    tag: "الهاشتاجات"
  };

  if (searchState.filter === "package" && !hasSubs) searchState.filter = "all";
  if (searchState.filter === "contract" && !hasContracts) searchState.filter = "all";

  document.querySelectorAll("[data-search-filter]").forEach((btn) => {
    const type = btn.getAttribute("data-search-filter");
    const hidden = (type === "package" && !hasSubs) || (type === "contract" && !hasContracts);
    btn.classList.toggle("hidden", hidden);
    const active = type === searchState.filter;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
    const count = counts && typeof counts[type] === "number" ? counts[type] : null;
    const baseLabel = labels[type] || type;
    btn.innerHTML = count !== null
      ? `<span>${escapeHtml(baseLabel)}</span><span class="search-chip-count tabular-nums">${count}</span>`
      : `<span>${escapeHtml(baseLabel)}</span>`;
  });

  const sortEl = document.getElementById("search-sort");
  if (sortEl) sortEl.value = searchState.sort;

  const fmtEl = document.getElementById("search-book-format");
  if (fmtEl) fmtEl.value = searchState.format;

  const freeBtn = document.getElementById("btn-search-free");
  if (freeBtn) {
    freeBtn.classList.toggle("is-active", searchState.freeOnly);
    freeBtn.setAttribute("aria-pressed", String(searchState.freeOnly));
  }
  const verifiedBtn = document.getElementById("btn-search-verified");
  if (verifiedBtn) {
    verifiedBtn.classList.toggle("is-active", searchState.verifiedOnly);
    verifiedBtn.setAttribute("aria-pressed", String(searchState.verifiedOnly));
  }

  document.getElementById("search-book-tools")?.classList.toggle("hidden", !showBookTools);
  document.getElementById("btn-search-reset")?.classList.toggle("hidden", !isSearchStateModified());
}

function resetSearchFilters() {
  searchState.filter = "all";
  searchState.sort = "relevance";
  searchState.format = "all";
  searchState.freeOnly = false;
  searchState.verifiedOnly = false;
  searchState.limit = SEARCH_PAGE_STEP;
  syncSearchUrl();
  renderSmartSearchResults();
}

function openSmartSearch() { navigate("search"); }
function closeSmartSearch() {
  if (storeHistoryDepth > 0) {
    storeHistoryDepth -= 1;
    history.back();
  } else {
    navigate(lastNonSearchRoute || "home");
  }
}

function bindHorizontalCapsuleDrag(container) {
  if (!container) return;
  container.querySelectorAll(".search-filter-row, .search-subtools, .search-chips-scroll, .ss-authors, .ss-books").forEach((strip) => {
    if (strip.dataset.dragScrollBound === "1") return;
    strip.dataset.dragScrollBound = "1";
    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let moved = false;
    strip.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      isDown = true;
      moved = false;
      startX = e.clientX;
      startScroll = strip.scrollLeft;
    });
    strip.addEventListener("pointermove", (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) {
        moved = true;
        strip.classList.add("is-dragging");
      }
      if (moved) strip.scrollLeft = startScroll - dx;
    });
    const endDrag = () => {
      if (!isDown) return;
      isDown = false;
      strip.classList.remove("is-dragging");
    };
    strip.addEventListener("pointerup", endDrag);
    strip.addEventListener("pointercancel", endDrag);
    strip.addEventListener("pointerleave", endDrag);
    strip.addEventListener("click", (e) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    }, true);
  });
}

function renderSearchPage(params) {
  currentRouteKey = "search";
  document.body.classList.add("is-search-page");
  restoreMainDock();
  els.storeView.replaceChildren(els.searchPage);
  els.searchPage.classList.remove("hidden");

  const nextFilter = params.get("type") || "all";
  const nextSort = params.get("sort") || "relevance";
  const nextFmt = params.get("fmt") || "all";
  searchState.filter = VALID_SEARCH_FILTERS.has(nextFilter) ? nextFilter : "all";
  searchState.sort = VALID_SEARCH_SORTS.has(nextSort) ? nextSort : "relevance";
  searchState.format = VALID_BOOK_FORMATS.has(nextFmt) ? nextFmt : "all";
  searchState.freeOnly = params.get("free") === "1";
  searchState.verifiedOnly = params.get("verified") === "1";
  searchState.limit = SEARCH_PAGE_STEP;

  els.searchInput.value = params.get("q") || "";
  syncSearchControlsUI();
  refreshIcons(els.searchPage);
  bindHorizontalCapsuleDrag(els.searchPage);
  renderSmartSearchResults();
  requestAnimationFrame(() => els.searchInput.focus({ preventScroll: true }));

  Promise.all([ensureAllAuthors(), ensureBundles(), ensureDistributors()]).then(() => {
    if (parseCurrentRoute().page === "search") renderSmartSearchResults();
  }).catch(() => {});
}

function bindSearchSuggestions() {
  els.searchResults.querySelectorAll("[data-sr-suggest]").forEach((b) => {
    b.addEventListener("click", () => {
      const term = b.getAttribute("data-sr-suggest") || "";
      els.searchInput.value = term;
      searchState.limit = SEARCH_PAGE_STEP;
      saveRecentSearch(term);
      syncSearchUrl();
      renderSmartSearchResults();
      els.searchInput.focus();
    });
  });
}

function renderSmartSearchResults() {
  const rawQ = els.searchInput.value.trim();
  const normQ = normalizeSearchText(rawQ);
  document.getElementById("btn-clear-smart-search")?.classList.toggle("hidden", !els.searchInput.value);
  const countEl = document.getElementById("search-result-count");
  const loadMoreWrap = document.getElementById("search-load-more-wrap");
  const loadMoreBtn = document.getElementById("btn-search-load-more");

  if (normQ.length < 2) {
    if (countEl) countEl.textContent = "";
    loadMoreWrap?.classList.add("hidden");
    syncSearchControlsUI(null, false);
    const popularTags = Store.tagsIndex.slice(0, 10);
    const recentSearches = readRecentSearches().slice(0, 8);
    const hasSubs = feature("store.subscriptions") && Store.packages.length > 0;
    const hasContracts = feature("contracts.tab");
    els.searchResults.innerHTML = `
      <div class="search-empty-panel">
        <div class="search-discover-intro">
          <h2 class="search-discover-title">اكتشف متجر صفقات كتابية</h2>
          <p class="search-hint-line">اكتب حرفين للبحث الفوري في الكتب والمؤلفين والوسوم والعروض والباقات ونقاط التوزيع.</p>
        </div>

        <section class="search-discover-section" aria-label="تصفح سريع">
          <div class="search-section-head">
            <strong class="search-section-title">تصفّح سريع</strong>
          </div>
          <div class="search-quick-row search-quick-grid">
            <button type="button" class="search-quick-tile" data-sr-quick="catalog">
              <span class="search-quick-icon"><i data-lucide="book-open"></i></span>
              <span class="search-quick-copy"><strong>كل الكتب</strong><small>أحدث الإصدارات</small></span>
            </button>
            ${hasSubs ? `
              <button type="button" class="search-quick-tile" data-sr-quick="subscriptions">
                <span class="search-quick-icon"><i data-lucide="crown"></i></span>
                <span class="search-quick-copy"><strong>باقات ${escapeHtml(Store.labels.appName || "SAAD")}</strong><small>قراءة رقمية بلا حدود</small></span>
              </button>
            ` : ""}
            <button type="button" class="search-quick-tile" data-sr-quick="authors">
              <span class="search-quick-icon"><i data-lucide="feather"></i></span>
              <span class="search-quick-copy"><strong>المؤلفون</strong><small>كتّاب الدار</small></span>
            </button>
            <button type="button" class="search-quick-tile" data-sr-quick="offers">
              <span class="search-quick-icon"><i data-lucide="gift"></i></span>
              <span class="search-quick-copy"><strong>العروض والباكجات</strong><small>مجموعات موفّرة</small></span>
            </button>
            ${hasContracts ? `
              <button type="button" class="search-quick-tile" data-sr-quick="contracts">
                <span class="search-quick-icon"><i data-lucide="file-signature"></i></span>
                <span class="search-quick-copy"><strong>التعاقدات</strong><small>أعمال متعاقد عليها</small></span>
              </button>
            ` : ""}
            <button type="button" class="search-quick-tile" data-sr-quick="distribution">
              <span class="search-quick-icon"><i data-lucide="map-pin"></i></span>
              <span class="search-quick-copy"><strong>نقاط التوزيع</strong><small>مكتبات ومنافذ بيع</small></span>
            </button>
          </div>
        </section>

        ${recentSearches.length ? `
          <section class="search-discover-section" aria-label="عمليات بحث أخيرة">
            <div class="search-section-head">
              <strong class="search-section-title">عمليات بحث أخيرة</strong>
              <button type="button" class="pill-btn search-mini-btn search-clear-recents-btn" id="btn-clear-recent-searches">مسح الكل</button>
            </div>
            <div class="search-chips-wrap search-chips-scroll">
              ${recentSearches.map((x) => `
                <span class="search-recent-chip">
                  <button type="button" class="search-recent-term" data-sr-suggest="${escapeHtml(x)}">
                    <i data-lucide="history" style="width:14px;height:14px;"></i><span>${escapeHtml(x)}</span>
                  </button>
                  <button type="button" class="search-recent-del" data-remove-recent="${escapeHtml(x)}" aria-label="حذف ${escapeHtml(x)} من السجل" title="حذف">
                    <i data-lucide="x" style="width:14px;height:14px;"></i>
                  </button>
                </span>`).join("")}
            </div>
          </section>` : ""}
        ${popularTags.length > 0 ? `
          <section class="search-discover-section search-tags-divider" aria-label="وسوم رائجة">
            <div class="search-section-head">
              <strong class="search-section-title">وسوم رائجة</strong>
            </div>
            <div class="search-chips-wrap search-chips-scroll">
              ${popularTags.map((t) => `<button type="button" class="hashtag-btn" data-sr-tag="${escapeHtml(t)}"><i data-lucide="hash" style="width:13px;height:13px;"></i><span>${escapeHtml(t)}</span></button>`).join("")}
            </div>
          </section>
        ` : ""}
      </div>
    `;
    els.searchResults.querySelectorAll("[data-sr-quick]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.getAttribute("data-sr-quick")));
    });
    els.searchResults.querySelectorAll("[data-sr-tag]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(`catalog?tag=${encodeURIComponent(btn.getAttribute("data-sr-tag"))}`));
    });
    els.searchResults.querySelectorAll("[data-remove-recent]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const term = btn.getAttribute("data-remove-recent");
        removeRecentSearch(term);
        showToast("تم حذف العنصر من سجل البحث.", "info", 2000);
        renderSmartSearchResults();
      });
    });
    els.searchResults.querySelector("#btn-clear-recent-searches")?.addEventListener("click", async () => {
      const ok = await confirmAction({
        title: "مسح سجل البحث",
        message: "هل أنت متأكد من مسح كل عمليات البحث الأخيرة؟",
        confirmText: "نعم، امسح الكل",
        cancelText: "تراجع",
        danger: true
      });
      if (!ok) return;
      try { localStorage.removeItem(RECENT_SEARCHES_KEY); } catch (_) {}
      showToast("تم مسح سجل البحث.", "info", 2200);
      renderSmartSearchResults();
    });
    bindSearchSuggestions();
    bindHorizontalCapsuleDrag(els.searchResults);
    refreshIcons(els.searchResults);
    return;
  }

  const pool = [];

  Store.books.forEach((b) => {
    const verified = isBookAuthorVerified(b);
    pool.push({
      type: "book",
      route: `book/${b.id}`,
      tags: b.tags || [],
      title: b.title || "",
      subtitle: `${b.authorName || "كتاب"}${b.category ? ` • ${b.category}` : ""}`,
      icon: "book-open",
      image: b.coverUrl || "",
      paperPrice: Number(b.paperPrice || 0),
      ratingAvg: Number(b.ratingAvg || 0),
      availability: b.availability || "both",
      isFree: b.isFree === true,
      authorVerified: verified,
      fields: [
        ["العنوان", b.title, 100],
        ["المؤلف", b.authorName, 75],
        ["التصنيف", b.category, 48],
        ["الفرع", b.branchName || b.branch, 48],
        ["الوسوم", b.tags || [], 58],
        ["النبذة", b.synopsis || b.description || b.summary || "", 28],
        ["ISBN", b.isbn, 90]
      ],
      suggestions: [b.title, b.authorName, b.category, b.branchName || b.branch, ...(b.tags || [])],
      hay: `${b.title || ""} ${b.authorName || ""} ${b.category || ""} ${b.branchName || b.branch || ""} ${(b.tags || []).join(" ")} ${b.synopsis || b.description || ""} ${b.isbn || ""}`.toLowerCase()
    });
  });

  Store.authors.forEach((a) => {
    pool.push({
      type: "author",
      route: `author/${a.id}`,
      suggestions: [a.name],
      title: a.name || "",
      subtitle: "مؤلف لدى الدار",
      icon: "feather",
      image: authorAvatarSrc(a),
      hay: `${a.name || ""} ${a.bio || ""}`.toLowerCase()
    });
  });

  if (feature("store.subscriptions")) {
    Store.packages.forEach((p) => {
      pool.push({
        type: "package",
        route: "subscriptions",
        suggestions: [p.name, "باقات الاشتراك"],
        title: p.name || "باقة اشتراك",
        subtitle: `اشتراك تطبيق ${Store.labels.appName || "SAAD"} • ${p.durationDays || 30} يوم`,
        icon: "crown",
        hay: `${p.name || ""} ${p.promoTagline || ""} اشتراك باقة باقات تطبيق saad vip`.toLowerCase()
      });
    });
  }

  Store.tagsIndex.forEach((t) => {
    pool.push({
      type: "tag",
      route: `catalog?tag=${encodeURIComponent(t)}`,
      tags: [t],
      title: `# ${t}`,
      subtitle: "هاشتاج — اضغط لعرض كل الكتب تحته",
      icon: "hash",
      hay: `${t} #${t}`.toLowerCase()
    });
  });

  if (feature("contracts.tab")) {
    Store.contracts.forEach((c) => {
      pool.push({
        type: "contract",
        route: `contract/${c.id}`,
        suggestions: [c.title, c.authorName, c.bookTitle],
        title: c.title || "",
        subtitle: "تعاقدات الدار",
        icon: "file-signature",
        image: c.imageUrl || "",
        hay: `${c.title || ""} ${c.summary || ""} ${c.authorName || ""} ${c.bookTitle || ""} تعاقد تعاقدات`.toLowerCase()
      });
    });
  }

  Store.bundles.forEach((bnd) => {
    pool.push({
      type: "bundle",
      route: bnd.id ? `bundle/${bnd.id}` : "offers",
      suggestions: [bnd.title],
      title: bnd.title || "",
      subtitle: "باكج عرض موفّر",
      icon: "gift",
      image: bnd.coverUrl || "",
      hay: `${bnd.title || ""} ${bnd.description || ""} عرض باكج`.toLowerCase()
    });
  });

  Store.distributors.forEach((dp) => {
    pool.push({
      type: "distributor",
      route: "distribution",
      suggestions: [dp.name, dp.country, dp.region],
      title: dp.name || "",
      subtitle: `نقطة توزيع • ${dp.country || ""} - ${dp.region || ""}`,
      icon: "map-pin",
      hay: `${dp.name || ""} ${dp.country || ""} ${dp.region || ""} ${dp.address || ""} مكتبة توزيع`.toLowerCase()
    });
  });

  pool.forEach((item) => {
    if (!item.fields) item.fields = [["العنوان", item.title, 90], ["الوصف", item.subtitle, 35], ["النبذة", item.hay, 25]];
  });

  const rankedAll = rankSearchItems(pool, rawQ, Math.max(pool.length, 500)).filter(({ item }) => {
    if (item.type !== "book") return true;
    if (searchState.format === "paper" && item.availability === "ebook_only") return false;
    if (searchState.format === "ebook" && item.availability === "paper_only") return false;
    if (searchState.freeOnly && !item.isFree) return false;
    if (searchState.verifiedOnly && !item.authorVerified) return false;
    return true;
  });

  const counts = { all: rankedAll.length, book: 0, author: 0, bundle: 0, package: 0, contract: 0, distributor: 0, tag: 0 };
  for (const { item } of rankedAll) {
    if (counts[item.type] !== undefined) counts[item.type] += 1;
  }

  let filtered = searchState.filter === "all"
    ? [...rankedAll]
    : rankedAll.filter(({ item }) => item.type === searchState.filter);

  if (searchState.sort === "title") {
    filtered.sort((a, b) => String(a.item.title).localeCompare(String(b.item.title), "ar"));
  } else if (searchState.sort === "title-desc") {
    filtered.sort((a, b) => String(b.item.title).localeCompare(String(a.item.title), "ar"));
  } else if (searchState.sort === "price-asc") {
    filtered.sort((a, b) => {
      const pa = a.item.type === "book" ? a.item.paperPrice : Number.POSITIVE_INFINITY;
      const pb = b.item.type === "book" ? b.item.paperPrice : Number.POSITIVE_INFINITY;
      return pa - pb || String(a.item.title).localeCompare(String(b.item.title), "ar");
    });
  } else if (searchState.sort === "price-desc") {
    filtered.sort((a, b) => {
      const pa = a.item.type === "book" ? a.item.paperPrice : -1;
      const pb = b.item.type === "book" ? b.item.paperPrice : -1;
      return pb - pa || String(a.item.title).localeCompare(String(b.item.title), "ar");
    });
  } else if (searchState.sort === "rating") {
    filtered.sort((a, b) => {
      const ra = a.item.type === "book" ? a.item.ratingAvg : -1;
      const rb = b.item.type === "book" ? b.item.ratingAvg : -1;
      return rb - ra || b.score - a.score;
    });
  }

  const showBookTools = (searchState.filter === "all" || searchState.filter === "book") && (counts.book > 0 || searchState.format !== "all" || searchState.freeOnly || searchState.verifiedOnly);
  syncSearchControlsUI(counts, showBookTools);

  const visibleMatches = filtered.slice(0, searchState.limit);
  if (countEl) {
    countEl.textContent = filtered.length > visibleMatches.length
      ? `عرض ${visibleMatches.length} من ${filtered.length} نتيجة`
      : `${filtered.length} نتيجة`;
  }

  const hasMore = filtered.length > visibleMatches.length;
  loadMoreWrap?.classList.toggle("hidden", !hasMore);
  if (hasMore && loadMoreBtn) {
    const rem = filtered.length - visibleMatches.length;
    loadMoreBtn.innerHTML = `<span>عرض المزيد (${Math.min(SEARCH_PAGE_STEP, rem)} من ${rem})</span>`;
  }

  const smartSuggestions = buildSmartSuggestions(pool, rawQ, { limit: 7 });

  if (filtered.length === 0 && (smartSuggestions.length === 0 || isSearchStateModified())) {
    els.searchResults.innerHTML = `
      <div class="empty-state" style="padding:26px;">
        <i data-lucide="search-x"></i>
        <p>ملقيناش نتائج مطابقة لـ «${escapeHtml(rawQ)}»${isSearchStateModified() ? " بالتصفية الحالية" : ""}</p>
        ${isSearchStateModified() ? `<button type="button" class="pill-btn" id="btn-empty-reset-search" style="margin-top:10px;"><i data-lucide="rotate-ccw"></i><span>عرض كل النتائج</span></button>` : ""}
      </div>
    `;
    els.searchResults.querySelector("#btn-empty-reset-search")?.addEventListener("click", resetSearchFilters);
    refreshIcons(els.searchResults);
    return;
  }

  const boldRest = (text) => {
    const t = String(text || "");
    const i = t.toLowerCase().indexOf(rawQ.toLowerCase());
    if (i < 0) return `<b>${escapeHtml(t)}</b>`;
    return `${escapeHtml(t.slice(0, i + rawQ.length))}<b>${escapeHtml(t.slice(i + rawQ.length))}</b>`;
  };
  const idxOf = (item) => visibleMatches.findIndex((m) => m.item === item);
  const rowHtml = ({ item, reasons }) => `
    <div class="smart-item ss-focusable" data-sr-i="${idxOf(item)}" role="button" tabindex="0">
      ${item.image
        ? `<img class="smart-item-thumb" src="${escapeHtml(safeUrl(item.image))}" alt="" loading="lazy" decoding="async" />`
        : `<div class="smart-item-thumb"><i data-lucide="${escapeHtml(item.icon || "sparkles")}" style="width:18px;height:18px;"></i></div>`}
      <div class="smart-item-info">
        <strong>${escapeHtml(item.title)}</strong>
        <small><i data-lucide="${escapeHtml(item.icon || "sparkles")}"></i><span>${escapeHtml(item.subtitle)}${reasons?.length ? ` • طابق: ${escapeHtml(reasons.join("، "))}` : ""}</span></small>
      </div>
      <i data-lucide="arrow-left" style="width:16px;height:16px;color:var(--text-muted);flex-shrink:0;"></i>
    </div>`;

  let resultsBodyHtml = "";
  if (searchState.filter === "all" && searchState.sort === "relevance") {
    const authors = visibleMatches.filter(({ item }) => item.type === "author");
    const books = visibleMatches.filter(({ item }) => item.type === "book");
    const rest = visibleMatches.filter(({ item }) => item.type !== "author" && item.type !== "book");
    resultsBodyHtml = `
      ${authors.length ? `<div class="ss-group-label">المؤلفون</div><div class="ss-authors">${authors.map(({ item }) => `
        <button type="button" class="ss-author-card ss-focusable" data-sr-i="${idxOf(item)}">
          ${item.image ? `<img src="${escapeHtml(safeUrl(item.image))}" alt="" loading="lazy" decoding="async" />` : `<span class="ss-author-fallback">${escapeHtml((item.title || "ص").charAt(0))}</span>`}
          <strong>${escapeHtml(item.title)}</strong>
          <small>مؤلف لدى الدار</small>
        </button>`).join("")}</div>` : ""}
      ${books.length ? `<div class="ss-group-label">الكتب</div><div class="ss-books">${books.map(({ item }) => `
        <button type="button" class="ss-book-card ss-focusable" data-sr-i="${idxOf(item)}">
          ${item.image ? `<img src="${escapeHtml(safeUrl(item.image))}" alt="" loading="lazy" decoding="async" />` : `<span class="ss-book-fallback">${escapeHtml((item.title || "ص").charAt(0))}</span>`}
          <strong>${escapeHtml(item.title)}</strong>
          <small>${escapeHtml(item.subtitle)}</small>
        </button>`).join("")}</div>` : ""}
      ${rest.length ? `<div class="ss-group-label">نتائج أخرى</div>${rest.map(rowHtml).join("")}` : ""}
    `;
  } else if (searchState.filter === "author") {
    resultsBodyHtml = `<div class="ss-group-label">المؤلفون</div><div class="ss-authors ss-grid">${visibleMatches.map(({ item }) => `
      <button type="button" class="ss-author-card ss-focusable" data-sr-i="${idxOf(item)}">
        ${item.image ? `<img src="${escapeHtml(safeUrl(item.image))}" alt="" loading="lazy" decoding="async" />` : `<span class="ss-author-fallback">${escapeHtml((item.title || "ص").charAt(0))}</span>`}
        <strong>${escapeHtml(item.title)}</strong>
        <small>مؤلف لدى الدار</small>
      </button>`).join("")}</div>`;
  } else if (searchState.filter === "book") {
    resultsBodyHtml = `<div class="ss-group-label">الكتب</div><div class="ss-books ss-grid">${visibleMatches.map(({ item }) => `
      <button type="button" class="ss-book-card ss-focusable" data-sr-i="${idxOf(item)}">
        ${item.image ? `<img src="${escapeHtml(safeUrl(item.image))}" alt="" loading="lazy" decoding="async" />` : `<span class="ss-book-fallback">${escapeHtml((item.title || "ص").charAt(0))}</span>`}
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.subtitle)}</small>
      </button>`).join("")}</div>`;
  } else {
    resultsBodyHtml = `<div class="ss-rows-list">${visibleMatches.map(rowHtml).join("")}</div>`;
  }

  els.searchResults.innerHTML = `
    ${smartSuggestions.length ? `<div class="ss-terms" role="listbox" aria-label="اقتراحات البحث">${smartSuggestions.map((sg) => `
      <button type="button" class="ss-term ss-focusable" data-sr-suggest="${escapeHtml(sg.text)}">
        <i data-lucide="${sg.kind === "tag" ? "hash" : "search"}"></i>
        <span class="ss-term-text">${boldRest(sg.text)}</span>
        <span class="ss-term-kind">${sg.kind === "tag" ? "هاشتاق" : "اقتراح"}</span>
      </button>`).join("")}</div>` : ""}
    ${resultsBodyHtml}
  `;

  els.searchResults.querySelectorAll("[data-sr-i]").forEach((row) => {
    const go = () => {
      const chosen = visibleMatches[Number(row.getAttribute("data-sr-i"))]?.item;
      saveRecentSearch(rawQ);
      if (chosen) navigate(chosen.route);
    };
    row.addEventListener("click", go);
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
    });
  });

  bindSearchSuggestions();
  bindHorizontalCapsuleDrag(els.searchResults);
  refreshIcons(els.searchResults);
}

async function renderRoute() {
  const myToken = ++routeRenderSeq;
  AccountHub.cleanup();
  SubscriptionsView.cleanup();

  const { page, id, params } = parseCurrentRoute();
  const ctx = {
    navigate,
    promptLogin,
    openOfficialPage,
    setContextualDock,
    restoreMainDock,
    isStale: () => myToken !== routeRenderSeq
  };

  window.scrollTo({ top: 0, behavior: "auto" });
  document.body.classList.toggle("is-search-page", page === "search");

  if (page === "search") {
    renderSearchPage(params);
  } else if (page === "catalog") {
    currentRouteKey = "catalog";
    restoreMainDock();
    await CatalogView.render(els.storeView, {
      ...ctx,
      cat: params.get("cat") || undefined,
      branch: params.get("branch") || undefined,
      tag: params.get("tag") ?? undefined,
      tab: params.get("tab") || undefined,
      hasUrlFilters: params.has("cat") || params.has("branch") || params.has("tag") || params.has("tab")
    });
  } else if (page === "book" && id) {
    currentRouteKey = "catalog";
    await BookDetail.render(els.storeView, {
      ...ctx,
      id,
      autoOpenApp: params.get("openApp") === "1"
    });
  } else if (page === "authors") {
    currentRouteKey = "authors";
    restoreMainDock();
    await AuthorsView.renderList(els.storeView, ctx);
  } else if (page === "author" && id) {
    currentRouteKey = "authors";
    await AuthorsView.renderDetail(els.storeView, { ...ctx, id });
  } else if (page === "bundle") {
    currentRouteKey = "offers";
    restoreMainDock();
    await OffersEvents.renderBundle(els.storeView, {
      ...ctx,
      id,
      ids: params.get("ids") || ""
    });
  } else if (page === "offers") {
    currentRouteKey = "offers";
    restoreMainDock();
    await OffersEvents.renderOffers(els.storeView, ctx);
  } else if (page === "events") {
    currentRouteKey = "events";
    restoreMainDock();
    await OffersEvents.renderEvents(els.storeView, ctx);
  } else if ((page === "contracts" || page === "contract") && feature("contracts.tab")) {
    currentRouteKey = "events";
    restoreMainDock();
    if (page === "contract" && id) await ContractsView.renderDetail(els.storeView, { ...ctx, id });
    else await ContractsView.renderList(els.storeView, ctx);
  } else if (page === "distribution") {
    currentRouteKey = "distribution";
    restoreMainDock();
    await OffersEvents.renderDistribution(els.storeView, ctx);
  } else if (page === "subscriptions") {
    currentRouteKey = "home";
    setContextualDock([
      { id: "back", icon: "arrow-right", label: "رجوع", onClick: () => navigate("home") },
      { id: "catalog", icon: "book-open", label: "المكتبة", onClick: () => navigate("catalog") },
      { id: "account", icon: "user-round", label: "حسابك", showText: true, onClick: () => navigate("account") }
    ]);
    await SubscriptionsView.render(els.storeView, ctx);
  } else if (page === "account") {
    currentRouteKey = "account";
    setContextualDock([
      { id: "home", icon: "home", label: "الرئيسية", onClick: () => navigate("home") },
      { id: "catalog", icon: "book-open", label: "المكتبة", onClick: () => navigate("catalog") },
      { id: "subs", icon: "crown", label: "الاشتراكات", onClick: () => navigate("subscriptions") }
    ]);
    await AccountHub.render(els.storeView, { ...ctx, initialTab: id || params.get("tab") || null });
  } else if (page === "assistant") {
    /* لا صفحة مساعد منفصلة: الرئيسية، والمحادثة تُفتح داخلها للمسجل فقط */
    currentRouteKey = "home";
    restoreMainDock();
    await HomeView.render(els.storeView, ctx);
    if (myToken === routeRenderSeq && assistantVisible()) {
      if (isRegisteredUser()) {
        if (!isAssistantWidgetOpen()) openAssistant();
      } else if (authResolved) {
        promptAssistantLogin();
      }
    }
  } else {
    currentRouteKey = "home";
    restoreMainDock();
    await HomeView.render(els.storeView, ctx);
  }
  syncQuotePlacement(page === "assistant" ? "home" : page);

  if (myToken !== routeRenderSeq) return;
  syncHeaderAccountUI();
}

// أحداث الواجهة الثابتة
els.bannerLogoLink?.addEventListener("click", (e) => {
  e.preventDefault();
  navigate("home");
});

document.getElementById("btn-store-theme")?.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-sfq-theme") === "dark" ? "dark" : "light";
  const next = cur === "dark" ? "light" : "dark";
  setStoreTheme(next);
  showToast(next === "dark" ? "تم تفعيل الوضع الداكن الدافئ." : "تم تفعيل الوضع الفاتح الورقي.", "info", 1800);
});
document.getElementById("btn-account-hub")?.addEventListener("click", () => navigate("account"));
document.getElementById("btn-open-smart-search")?.addEventListener("click", openSmartSearch);
document.getElementById("btn-close-smart-search")?.addEventListener("click", closeSmartSearch);
document.getElementById("btn-clear-smart-search")?.addEventListener("click", () => {
  clearTimeout(searchDebounceTimer);
  els.searchInput.value = "";
  searchState.limit = SEARCH_PAGE_STEP;
  syncSearchUrl();
  renderSmartSearchResults();
  els.searchInput.focus();
});
document.getElementById("btn-search-reset")?.addEventListener("click", () => {
  resetSearchFilters();
  showToast("تمت إعادة ضبط فلاتر البحث.", "info", 2000);
});
document.querySelectorAll("[data-search-filter]").forEach((btn) => btn.addEventListener("click", () => {
  searchState.filter = btn.getAttribute("data-search-filter") || "all";
  searchState.limit = SEARCH_PAGE_STEP;
  syncSearchUrl();
  renderSmartSearchResults();
}));
document.getElementById("search-sort")?.addEventListener("change", (e) => {
  searchState.sort = e.target.value || "relevance";
  searchState.limit = SEARCH_PAGE_STEP;
  syncSearchUrl();
  renderSmartSearchResults();
});
document.getElementById("search-book-format")?.addEventListener("change", (e) => {
  searchState.format = e.target.value || "all";
  searchState.limit = SEARCH_PAGE_STEP;
  syncSearchUrl();
  renderSmartSearchResults();
});
document.getElementById("btn-search-free")?.addEventListener("click", () => {
  searchState.freeOnly = !searchState.freeOnly;
  searchState.limit = SEARCH_PAGE_STEP;
  syncSearchUrl();
  renderSmartSearchResults();
});
document.getElementById("btn-search-verified")?.addEventListener("click", () => {
  searchState.verifiedOnly = !searchState.verifiedOnly;
  searchState.limit = SEARCH_PAGE_STEP;
  syncSearchUrl();
  renderSmartSearchResults();
});
document.getElementById("btn-search-load-more")?.addEventListener("click", () => {
  searchState.limit += SEARCH_PAGE_STEP;
  renderSmartSearchResults();
});
document.getElementById("btn-search-share")?.addEventListener("click", (e) => {
  const btn = e.currentTarget;
  const url = `${location.origin}${location.pathname}${buildSearchQueryString()}`;
  runButtonAction(btn, async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("نُسخ رابط البحث.", "success");
      return true;
    } catch {
      showToast(url, "info", 5000);
      return false;
    }
  }, { loadingText: "جارٍ النسخ...", doneText: "تم النسخ", doneDuration: 1000 });
});
let searchDebounceTimer = null;
els.searchInput?.addEventListener("input", () => {
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    searchState.limit = SEARCH_PAGE_STEP;
    syncSearchUrl();
    renderSmartSearchResults();
  }, 90);
});
els.searchInput?.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    const items = [...els.searchResults.querySelectorAll(".ss-focusable")];
    if (!items.length) return;
    e.preventDefault();
    const cur = items.findIndex((el) => el.classList.contains("ss-active"));
    const next = e.key === "ArrowDown" ? Math.min(items.length - 1, cur + 1) : Math.max(0, cur - 1);
    items.forEach((el) => el.classList.remove("ss-active"));
    items[next].classList.add("ss-active");
    items[next].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    const active = els.searchResults.querySelector(".ss-focusable.ss-active");
    if (active) { e.preventDefault(); active.click(); return; }
    clearTimeout(searchDebounceTimer);
    saveRecentSearch(els.searchInput.value);
    searchState.limit = SEARCH_PAGE_STEP;
    syncSearchUrl();
    renderSmartSearchResults();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && parseCurrentRoute().page === "search" && els.searchInput.value) {
    clearTimeout(searchDebounceTimer);
    els.searchInput.value = "";
    searchState.limit = SEARCH_PAGE_STEP;
    syncSearchUrl();
    renderSmartSearchResults();
  }
});

document.getElementById("btn-nudge-open-cart")?.addEventListener("click", () => navigate("account/cart"));
document.getElementById("btn-nudge-dismiss")?.addEventListener("click", () => {
  nudgeDismissed = true;
  els.cartNudgeWrap.classList.add("hidden");
});

document.getElementById("btn-pwa-install")?.addEventListener("click", (e) => {
  const btn = e.currentTarget;
  if (!deferredPwaPrompt) {
    if (isIosDevice) openIosPwaGuideModal();
    return;
  }
  runButtonAction(
    btn,
    async () => {
      deferredPwaPrompt.prompt();
      const res = await deferredPwaPrompt.userChoice;
      deferredPwaPrompt = null;
      if (res?.outcome === "accepted") {
        els.pwaNudgeWrap?.classList.add("hidden");
        showToast("جاري تثبيت المتجر على شاشتك الرئيسية.", "success");
        return true;
      }
      return false;
    },
    { loadingText: "جاري التثبيت...", doneText: "تم", restoreAfter: true }
  );
});

document.getElementById("btn-pwa-dismiss")?.addEventListener("click", () => {
  sessionStorage.setItem("safaqat_store_pwa_dismissed", "1");
  els.pwaNudgeWrap?.classList.add("hidden");
});

document.querySelectorAll("[data-open-page]").forEach((btn) => {
  btn.addEventListener("click", () => openOfficialPage(btn.getAttribute("data-open-page")));
});

window.addEventListener("popstate", () => {
renderRoute();
});
window.addEventListener("hashchange", renderRoute);
subscribeStore(() => syncHeaderAccountUI());

// تشغيل فوري من الكاش ثم تحديث حي بدون سباقات أو تكرار رسم.
// الجلسة تُسجَّل قبل انتظار البيانات: التاج/الحساب لا ينتظران Firestore،
// وأي تعثّر في التحميل لا يترك هيكل التحميل معلّقاً للأبد.

// دخول الموظفين: مخفي افتراضياً ولا يظهر أبداً إلا لحساب موظف مصرح
// (المطور الرئيسي أو وثيقة staff_accounts نشطة لبريد موثّق) — فشل مغلق.
async function syncStaffEntryVisibility(user) {
  const link = document.getElementById("staff-entry-link");
  if (!link) return;
  const hide = () => { link.classList.add("hidden"); link.hidden = true; link.setAttribute("aria-hidden", "true"); link.tabIndex = -1; };
  hide();
  const email = String(user?.email || "").toLowerCase().trim();
  if (!email || user.emailVerified !== true) return;
  let allowed = email === "rawialshamal@gmail.com";
  if (!allowed) {
    try {
      const snap = await getDoc(doc(db, "staff_accounts", email));
      allowed = snap.exists() && snap.data()?.active !== false;
    } catch (_) { allowed = false; }
  }
  // لا تُظهر إن تغيّر الحساب أثناء التحقق
  if (allowed && String(auth?.currentUser?.email || "").toLowerCase().trim() === email) {
    link.classList.remove("hidden"); link.hidden = false;
    link.removeAttribute("aria-hidden"); link.tabIndex = 0;
  }
}

let coreLoaded = false;
let paypalReturnTried = false;
/* عودة العميل من PayPal: الالتقاط عند الجسر بمعرّفات فقط، مرة واحدة
 * بعد توفر جلسة الدخول؛ المتصفح لا يوسم شيئاً مدفوعاً بنفسه. */
async function completePaypalReturnOnce() {
  if (paypalReturnTried) return;
  paypalReturnTried = true;
  try {
    const { completePaypalReturnIfAny } = await import("./core/bridge-client.js");
    const result = await completePaypalReturnIfAny();
    if (!result) return;
    if (result.ok) {
      showToast("تم تأكيد دفعك الإلكتروني بنجاح، وفاتورتك في طريقها لبريدك المسجل.", "success", 6000);
      renderRoute();
    } else {
      showToast(result.message || "تعذر تأكيد الدفع الإلكتروني؛ راجع حالة طلبك في «طلباتي».", "warning", 6000);
    }
  } catch (err) {
    showToast(err?.message || "تعذر تأكيد الدفع الإلكتروني؛ راجع حالة طلبك في «طلباتي».", "danger", 6000);
  }
}
async function bootstrap() {
  applySiteChrome();
  refreshIcons(els.storeShell);

  onAuthStateChanged(auth, async (user) => {
    const prevUid = lastSyncedUid;
    const nextUid = user?.uid || null;
    const isFirstGuestBoot = prevUid === undefined && nextUid === null;
    lastSyncedUid = nextUid;
    authResolved = true;

    await syncUserSession(user).catch(() => {});
    if (nextUid) completePaypalReturnOnce();
    syncStaffEntryVisibility(user).catch(() => {});
    syncHeaderAccountUI();
    if (assistantBooted) refreshAssistantAccess();
    if (nextUid) loadRemoteAssistantPrefs(nextUid);

    // عند تسجيل الخروج تُغلق محادثة المساعد فوراً (للمسجلين فقط)
    if (!nextUid && assistantWidgetMounted) {
      cleanupWidget();
      assistantWidgetMounted = false;
    }

    if (!coreLoaded) return; // bootstrap سيرسم بالحالة الأحدث بعد التحميل
    const { page } = parseCurrentRoute();
    if (isFirstGuestBoot && page !== "assistant") return;
    if (prevUid === nextUid && page !== "assistant") return;
    if (page === "account" || page === "book" || page === "subscriptions" || page === "home" || page === "assistant") {
      renderRoute();
    }
  });

  if (Store.books.length > 0) {
    renderRoute();
  }

  try {
    await loadInitialCoreData();
  } catch (_) { /* كتالوج الجسر/الكاش يغطيان العرض عند تعثّر Firestore */ }
  coreLoaded = true;

  if (Store.runtime.maintenanceMode) {
    els.maintMessage.textContent = Store.runtime.maintenanceMessage || "بنحدّث الموقع حالياً، شوي وراجعين!";
    els.storeShell.classList.add("hidden");
    els.maintScreen.classList.remove("hidden");
    refreshIcons(els.maintScreen);
    return;
  }

  applySiteChrome();
  syncHeaderAccountUI();
  await renderRoute();
  startAssistantSystems();
}

bootstrap();
