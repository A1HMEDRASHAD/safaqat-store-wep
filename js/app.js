import {
  auth,
  db,
  doc,
  getDoc,
  loginWithGoogle,
  onAuthStateChanged
} from "./core/firebase-client.js";
import {
  Store,
  subscribeStore,
  hydrateFromCache,
  loadInitialCoreData,
  syncUserSession,
  getCartTotalCount,
  isVipSubscriber,
  ensureAllAuthors,
  ensureBundles,
  ensureDistributors,
  feature
} from "./core/store.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  showToast,
  openModal,
  closeModal,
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
import * as AssistantView from "./modules/assistant-view.js";
import { mountAssistantWidget, cleanupWidget, toggleAssistantWidget } from "./modules/assistant-view.js";
import {
  getSavedPersona,
  savePersona,
  getPersonaMeta,
  getAssistantPrefs,
  saveAssistantPrefs,
  mountAssistantHome
} from "./modules/assistant-avatars.js";
import { mountQuoteBar, cleanupQuoteBar, mountHeroQuote, cleanupHeroQuote, LITERARY_QUOTES } from "./modules/quote-bar.js";

// 1. إقلاع فوري من التخزين المحلي بصفر انتظار
hydrateFromCache();

// 2. تسجيل Service Worker لتطبيق الويب PWA وتفعيله بسلاسة
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      if (reg.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
      }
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
  searchOverlay: document.getElementById("search-overlay"),
  searchInput: document.getElementById("smart-global-search"),
  searchResults: document.getElementById("smart-global-results")
};

/* ============================================================================
 * المساعدة مي/راوي + المقولات: تركيب بعد الإقلاع بمفاتيح إيقاف فوري
 * assistant.mai / assistant.quotes (افتراضياً مفعّلان) مع تحقق دوري كل
 * 20 ثانية من جسر الدار فيُخفى/يُظهر كل منهما فوراً دون إعادة تحميل.
 * الرئيسية: الاقتباس داخل الهيرو مكان الوصف المخفي؛ بقية الصفحات: الشريط
 * النحيف تحت البنر. لا شريط تحت البنر في الرئيسية.
 * ========================================================================== */
let assistantMaiOn = true;
let assistantPrefs = getAssistantPrefs(); // تفضيلات المستخدم من إعدادات حسابه فقط
let assistantHome = null;                // منزل المساعد الحي فوق الشريط (overlay)
let assistantQuotesOn = true;
let assistantBooted = false;
let assistantWidgetMounted = false;
let mergedQuotes = LITERARY_QUOTES;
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
/* إظهار المساعد كلياً: مفتاح الدار + تفضيل المستخدم في حسابه (إخفاؤه يخفي الجسم والأيقونة معاً) */
function assistantVisible() { return maiEnabled() && assistantPrefs.visible; }
function quotesEnabled() { return assistantBooted ? assistantQuotesOn : feature("assistant.quotes"); }

/* فتح المحادثة من أيقونة الشريط أو من جسم المساعد الحي — بوابة المسجلين ثابتة */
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
  home: "الرئيسية", catalog: "المكتبة", authors: "المؤلفون", offers: "العروض",
  events: "الفعاليات", distribution: "نقاط التوزيع", subscriptions: "باقات الاشتراك",
  account: "حسابك", "account/cart": "سلة المشتريات", "account/orders": "طلباتك",
  assistant: "صفحة المساعد"
};
function assistantRouteLabel(route) {
  const clean = String(route || "home").replace(/^#?\/?/, "").split("?")[0];
  if (ASSISTANT_ROUTE_LABELS[clean]) return ASSISTANT_ROUTE_LABELS[clean];
  if (clean.startsWith("book/")) return "صفحة الكتاب";
  if (clean.startsWith("author/")) return "صفحة المؤلف";
  if (clean.startsWith("account/")) return "حسابك";
  return "وجهتك";
}

/* مرافقة التنقل الداخلي من المحادثة: فقاعة تؤكد الوجهة وحركة مرافقة،
   ثم تنقّل فعلي دون رجوع لنافذة المحادثة، وبقاء المساعد ظاهراً بعد الوصول */
let assistantNavTimer = null;
function accompanyNavigate(route) {
  const label = assistantRouteLabel(route);
  const livelyHome = assistantHome && assistantPrefs.visible && assistantPrefs.home && assistantPrefs.motion === "lively";
  if (!livelyHome) {
    navigate(route);
    assistantHome?.accompany({ label, arrived: true });
    return;
  }
  assistantHome.accompany({ label });
  clearTimeout(assistantNavTimer);
  assistantNavTimer = setTimeout(() => {
    navigate(route);
    assistantHome?.accompany({ label, arrived: true });
  }, 620);
}

function assistantCtx() {
  return { navigate: accompanyNavigate, promptLogin };
}

function applyAssistantVisibility() {
  if (!assistantBooted) return;
  if (assistantVisible()) {
    if (!assistantWidgetMounted) {
      mountAssistantWidget(assistantCtx());
      assistantWidgetMounted = true;
    }
    if (!assistantHome) assistantHome = mountAssistantHome({ onOpen: openAssistant });
    assistantHome?.setPersona(getSavedPersona());
    assistantHome?.setPrefs(assistantPrefs);
  } else {
    if (assistantWidgetMounted) {
      cleanupWidget();
      AssistantView.cleanup();
      assistantWidgetMounted = false;
    }
    assistantHome?.setPrefs(assistantPrefs);
    if (parseCurrentRoute().page === "assistant") navigate("home");
  }
  assistantHome?.sync();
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
      mountHeroQuote(heroHost, { quotes: mergedQuotes });
      mountedQuoteMode = "hero";
      mountedQuoteHost = heroHost;
    }
    return;
  }
  cleanupHeroQuote();
  if (!root) return;
  root.classList.remove("hidden");
  if (force || mountedQuoteMode !== "bar" || mountedQuoteHost !== root) {
    mountQuoteBar(root, { quotes: mergedQuotes });
    mountedQuoteMode = "bar";
    mountedQuoteHost = root;
  }
}

async function loadVerifiedQuotes() {
  try {
    const res = await fetch("https://api.safaqatkitabiya.com/catalog/quotes.json", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const verified = (Array.isArray(data?.quotes) ? data.quotes : [])
      .filter((q) => q && q.verified === true && String(q.text || "").trim())
      .map((q) => ({ text: String(q.text).trim(), author: String(q.author || "").trim() }));
    if (!verified.length) return;
    const seen = new Set(LITERARY_QUOTES.map((q) => q.text));
    mergedQuotes = [...LITERARY_QUOTES, ...verified.filter((q) => !seen.has(q.text))];
    syncQuotePlacement(parseCurrentRoute().page, true);
  } catch (_) {}
}

async function pollAssistantFeatures() {
  try {
    const res = await fetch("https://api.safaqatkitabiya.com/features", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const flags = data?.flags || {};
    const nextMai = typeof flags["assistant.mai"] === "boolean" ? flags["assistant.mai"] : true;
    const nextQuotes = typeof flags["assistant.quotes"] === "boolean" ? flags["assistant.quotes"] : true;
    if (nextMai !== assistantMaiOn) {
      assistantMaiOn = nextMai;
      applyAssistantVisibility();
      if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
    }
    if (nextQuotes !== assistantQuotesOn) {
      assistantQuotesOn = nextQuotes;
      syncQuotePlacement(parseCurrentRoute().page, true);
    }
  } catch (_) {}
}

/* تفضيلات المساعد المحفوظة في حساب المستخدم تتغلب على المحلية عند تسجيل الدخول */
async function loadRemoteAssistantPrefs(uid) {
  try {
    const snap = await getDoc(doc(db, "users", uid));
    const remote = snap.exists() ? snap.data()?.assistantPrefs : null;
    if (!remote || typeof remote !== "object") return;
    if (remote.persona === "mai" || remote.persona === "rawi") savePersona(remote.persona);
    assistantPrefs = saveAssistantPrefs(remote);
    applyAssistantVisibility();
    assistantHome?.setPersona(getSavedPersona());
    if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
  } catch (_) {}
}

function startAssistantSystems() {
  assistantMaiOn = feature("assistant.mai");
  assistantQuotesOn = feature("assistant.quotes");
  assistantBooted = true;
  applyAssistantVisibility();
  syncQuotePlacement(parseCurrentRoute().page, true);
  loadVerifiedQuotes();
  pollAssistantFeatures();
  if (featurePollTimer) clearInterval(featurePollTimer);
  featurePollTimer = setInterval(pollAssistantFeatures, 20000);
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
    window.history.pushState({}, "", nextUrl);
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

async function openOfficialPage(pageId) {
  const metaMap = {
    about: { title: "عن الدار والمنصة", icon: "info" },
    privacy: { title: "سياسة الخصوصية", icon: "shield-check" },
    terms: { title: "شروط الاستخدام", icon: "file-text" },
    shipping: { title: "سياسة الشحن والاستبدال", icon: "truck" }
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
        ${escapeHtml(data?.content || "جاري تحديث محتوى هذه الصفحة من إدارة الدار.")}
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

  // الشعار المتكيف في البانر
  const logoSrc = safeUrl(b.logoUrl) || "./assets/logo.png";
  els.bannerLogoImg.alt = siteName;
  els.bannerLogoFallback.textContent = siteName;
  els.bannerLogoImg.onerror = () => {
    els.bannerLogoImg.classList.add("hidden");
    els.bannerLogoFallback.classList.remove("hidden");
  };
  els.bannerLogoImg.onload = () => {
    els.bannerLogoImg.classList.remove("hidden");
    els.bannerLogoFallback.classList.add("hidden");
  };
  if (els.bannerLogoImg.getAttribute("src") !== logoSrc) {
    els.bannerLogoImg.src = logoSrc;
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
        label: `المساعدة مع ${getPersonaMeta(getSavedPersona()).name}`,
        className: "dock-assistant-btn",
        avatarHtml: `<span class="dock-assistant-icon" aria-hidden="true"><svg class="saf-ai-star-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" fill="currentColor" /><path d="M19 3L19.8 5.2L22 6L19.8 6.8L19 9L18.2 6.8L16 6L18.2 5.2L19 3Z" fill="currentColor" opacity="0.85" /></svg></span><span class="dock-assistant-name">${getPersonaMeta(getSavedPersona()).name}</span>`,
        noActive: true,
        onClick: openAssistant
      }]
    : items;
  renderMorphingDock(withAssistant, opts);
}

window.addEventListener("safaqat:assistant-persona", () => {
  assistantHome?.setPersona(getSavedPersona());
  if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
  assistantHome?.sync();
});

/* تفضيلات المساعد من إعدادات الحساب فقط: تُطبَّق فوراً على الجسم والأيقونة والمحادثة */
window.addEventListener("safaqat:assistant-prefs", (e) => {
  assistantPrefs = saveAssistantPrefs(e?.detail || {});
  applyAssistantVisibility();
  if (lastDockRender) renderDockWithAssistant(lastDockRender.items, lastDockRender.opts);
  assistantHome?.sync();
});

/* مرافقة تنقّل الشريط السفلي: يمشي المساعد نحو القسم المختار مع فقاعة تأكيد */
window.addEventListener("safaqat:dock-nav", (e) => {
  const { label, centerX } = e?.detail || {};
  if (label) assistantHome?.accompany({ label, targetX: centerX });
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

  if (Store.user?.photoURL) {
    els.headerUserAvatar.src = safeUrl(Store.user.photoURL);
    els.headerUserAvatar.classList.remove("hidden");
    els.headerUserIcon.classList.add("hidden");
  } else {
    els.headerUserAvatar.classList.add("hidden");
    els.headerUserIcon.classList.remove("hidden");
  }

  els.headerVipRing?.classList.toggle("hidden", !isVipSubscriber());

  const showNudge = count > 0 && !nudgeDismissed && currentRouteKey !== "account";
  els.cartNudgeWrap.classList.toggle("hidden", !showNudge);
  if (showNudge) {
    els.cartNudgeText.textContent = `عندك (${count}) منتج مستنيك في السلة — كمّل طلبك دلوقتي قبل ما تخلص النسخ.`;
  }
}

/* ============================================================================
 * البحث الذكي الخوارزمي المنبثق (كتب، مؤلفون، هاشتاجات، باقات، باكجات، ومكتبات)
 * ========================================================================== */

function openSmartSearch() {
  els.searchOverlay.classList.remove("hidden");
  syncBodyScrollLock();
  els.searchInput.value = "";
  els.searchInput.focus();
  renderSmartSearchResults();
  Promise.all([ensureAllAuthors(), ensureBundles(), ensureDistributors()]).catch(() => {});
}

function closeSmartSearch() {
  els.searchOverlay.classList.add("hidden");
  syncBodyScrollLock();
}

function renderSmartSearchResults() {
  const q = els.searchInput.value.trim().toLowerCase();
  if (q.length < 2) {
    const popularTags = Store.tagsIndex.slice(0, 10);
    const hasSubs = feature("store.subscriptions") && Store.packages.length > 0;
    els.searchResults.innerHTML = `
      <div style="padding:14px;display:flex;flex-direction:column;gap:12px;">
        <p class="text-muted" style="font-size:0.86rem;display:flex;align-items:center;gap:6px;">
          <i data-lucide="sparkles" style="width:15px;height:15px;color:var(--brand-500);"></i>
          <span>اكتب حرفين بس وهتلاقي الكتب والمؤلفين والهاشتاجات والباقات فوراً:</span>
        </p>

        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button type="button" class="pill-btn" data-sr-quick="catalog">
            <i data-lucide="book-open"></i><span>كل الكتب</span>
          </button>
          ${hasSubs ? `
            <button type="button" class="pill-btn" data-sr-quick="subscriptions">
              <i data-lucide="crown"></i><span>باقات تطبيق ${escapeHtml(Store.labels.appName || "ص")}</span>
            </button>
          ` : ""}
          <button type="button" class="pill-btn" data-sr-quick="authors">
            <i data-lucide="feather"></i><span>المؤلفون</span>
          </button>
          <button type="button" class="pill-btn" data-sr-quick="offers">
            <i data-lucide="gift"></i><span>العروض والباكجات</span>
          </button>
        </div>

        ${popularTags.length > 0 ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--glass-border);">
            ${popularTags.map((t) => `<button type="button" class="hashtag-btn" data-sr-tag="${escapeHtml(t)}"><i data-lucide="hash" style="width:12px;height:12px;"></i><span>${escapeHtml(t)}</span></button>`).join("")}
          </div>
        ` : ""}
      </div>
    `;
    els.searchResults.querySelectorAll("[data-sr-quick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeSmartSearch();
        navigate(btn.getAttribute("data-sr-quick"));
      });
    });
    els.searchResults.querySelectorAll("[data-sr-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeSmartSearch();
        navigate(`catalog?tag=${encodeURIComponent(btn.getAttribute("data-sr-tag"))}`);
      });
    });
    refreshIcons(els.searchResults);
    return;
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const pool = [];

  Store.books.forEach((b) => {
    pool.push({
      route: `book/${b.id}`,
      title: b.title || "",
      subtitle: `${b.authorName || "كتاب"}${b.category ? ` • ${b.category}` : ""}`,
      icon: "book-open",
      image: b.coverUrl || "",
      hay: `${b.title || ""} ${b.authorName || ""} ${b.category || ""} ${b.branchName || ""} ${(b.tags || []).join(" ")} ${b.isbn || ""}`.toLowerCase()
    });
  });

  Store.authors.forEach((a) => {
    pool.push({
      route: `author/${a.id}`,
      title: a.name || "",
      subtitle: "مؤلف لدى الدار",
      icon: "feather",
      image: a.avatarUrl || "",
      hay: `${a.name || ""} ${a.bio || ""}`.toLowerCase()
    });
  });

  if (feature("store.subscriptions")) {
    Store.packages.forEach((p) => {
      pool.push({
        route: "subscriptions",
        title: p.name || "باقة اشتراك",
        subtitle: `اشتراك تطبيق ${Store.labels.appName || "ص"} • ${p.durationDays || 30} يوم`,
        icon: "crown",
        hay: `${p.name || ""} ${p.promoTagline || ""} اشتراك باقة باقات تطبيق ص vip`.toLowerCase()
      });
    });
  }

  Store.tagsIndex.forEach((t) => {
    pool.push({
      route: `catalog?tag=${encodeURIComponent(t)}`,
      title: `# ${t}`,
      subtitle: "هاشتاج — اضغط لعرض كل الكتب تحته",
      icon: "hash",
      hay: `${t} #${t}`.toLowerCase()
    });
  });

  if (feature("contracts.tab")) {
    Store.contracts.forEach((c) => {
      pool.push({
        route: `contract/${c.id}`,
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
      route: "offers",
      title: bnd.title || "",
      subtitle: "باكج عرض موفّر",
      icon: "gift",
      image: bnd.coverUrl || "",
      hay: `${bnd.title || ""} ${bnd.description || ""} عرض باكج`.toLowerCase()
    });
  });

  Store.distributors.forEach((dp) => {
    pool.push({
      route: "distribution",
      title: dp.name || "",
      subtitle: `نقطة توزيع • ${dp.country || ""} - ${dp.region || ""}`,
      icon: "map-pin",
      hay: `${dp.name || ""} ${dp.country || ""} ${dp.region || ""} ${dp.address || ""} مكتبة توزيع`.toLowerCase()
    });
  });

  const matches = pool
    .map((item) => {
      let score = 0;
      for (const tok of tokens) {
        if (!item.hay.includes(tok)) return null;
        score += item.title.toLowerCase().startsWith(tok) ? 10 : 4;
      }
      return { item, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  if (matches.length === 0) {
    els.searchResults.innerHTML = `
      <div class="empty-state" style="padding:26px;">
        <i data-lucide="search-x"></i>
        <p>ملقيناش نتائج مطابقة لـ «${escapeHtml(q)}»</p>
      </div>
    `;
    refreshIcons(els.searchResults);
    return;
  }

  els.searchResults.innerHTML = matches.map(({ item }, idx) => `
    <div class="smart-item" data-sr-i="${idx}" role="button" tabindex="0">
      ${item.image
        ? `<img class="smart-item-thumb" src="${escapeHtml(safeUrl(item.image))}" alt="" />`
        : `<div class="smart-item-thumb"><i data-lucide="${escapeHtml(item.icon || "sparkles")}" style="width:18px;height:18px;"></i></div>`
      }
      <div class="smart-item-info">
        <strong>${escapeHtml(item.title)}</strong>
        <small><i data-lucide="${escapeHtml(item.icon || "sparkles")}"></i><span>${escapeHtml(item.subtitle)}</span></small>
      </div>
      <i data-lucide="arrow-left" style="width:16px;height:16px;color:var(--text-muted);flex-shrink:0;"></i>
    </div>
  `).join("");

  els.searchResults.querySelectorAll("[data-sr-i]").forEach((row) => {
    const go = () => {
      const chosen = matches[Number(row.getAttribute("data-sr-i"))]?.item;
      closeSmartSearch();
      if (chosen) navigate(chosen.route);
    };
    row.addEventListener("click", go);
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    });
  });

  refreshIcons(els.searchResults);
}

async function renderRoute() {
  const myToken = ++routeRenderSeq;
  AccountHub.cleanup();
  SubscriptionsView.cleanup();
  AssistantView.cleanup();

  const { page, id, params } = parseCurrentRoute();
  const ctx = {
    navigate,
    promptLogin,
    openOfficialPage,
    setContextualDock,
    restoreMainDock,
    isStale: () => myToken !== routeRenderSeq
  };

  window.scrollTo({ top: 0, behavior: "smooth" });

  if (page === "catalog") {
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
  } else if (page === "assistant" && assistantVisible() && authResolved && !isRegisteredUser()) {
    // ?p=assistant لغير المسجل: الرئيسية + توجيه لتسجيل الدخول، بلا محادثة
    currentRouteKey = "home";
    restoreMainDock();
    await HomeView.render(els.storeView, ctx);
    if (myToken === routeRenderSeq) promptAssistantLogin();
  } else if (page === "assistant" && assistantVisible()) {
    // قبل حسم الجلسة يعرض AssistantView بطاقة مقفلة فقط، ثم يعيد onAuthStateChanged الرسم
    currentRouteKey = "home";
    setContextualDock([
      { id: "back", icon: "arrow-right", label: "رجوع", onClick: () => navigate("home") },
      { id: "catalog", icon: "book-open", label: "المكتبة", onClick: () => navigate("catalog") },
      { id: "account", icon: "user-round", label: "حسابك", showText: true, onClick: () => navigate("account") }
    ]);
    await AssistantView.render(els.storeView, ctx);
  } else {
    currentRouteKey = "home";
    restoreMainDock();
    await HomeView.render(els.storeView, ctx);
  }
  syncQuotePlacement(page === "assistant" && (!maiEnabled() || (authResolved && !isRegisteredUser())) ? "home" : page);

  if (myToken !== routeRenderSeq) return;
  syncHeaderAccountUI();
}

// أحداث الواجهة الثابتة
els.bannerLogoLink?.addEventListener("click", (e) => {
  e.preventDefault();
  navigate("home");
});

document.getElementById("btn-account-hub")?.addEventListener("click", () => navigate("account"));
document.getElementById("btn-open-smart-search")?.addEventListener("click", openSmartSearch);
document.getElementById("btn-close-smart-search")?.addEventListener("click", closeSmartSearch);
els.searchOverlay?.addEventListener("click", (e) => {
  if (e.target === els.searchOverlay) closeSmartSearch();
});
els.searchInput?.addEventListener("input", renderSmartSearchResults);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && els.searchOverlay && !els.searchOverlay.classList.contains("hidden")) {
    closeSmartSearch();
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
  if (els.searchOverlay && !els.searchOverlay.classList.contains("hidden")) {
    closeSmartSearch();
  }
  renderRoute();
});
window.addEventListener("hashchange", renderRoute);
subscribeStore(() => syncHeaderAccountUI());

// تشغيل فوري من الكاش ثم تحديث حي من Firestore بدون سباقات أو تكرار رسم
async function bootstrap() {
  applySiteChrome();
  refreshIcons(els.storeShell);

  if (Store.books.length > 0) {
    renderRoute();
  }

  await loadInitialCoreData();

  if (Store.runtime.maintenanceMode) {
    els.maintMessage.textContent = Store.runtime.maintenanceMessage || "بنحدّث الموقع حالياً، شوي وراجعين!";
    els.storeShell.classList.add("hidden");
    els.maintScreen.classList.remove("hidden");
    refreshIcons(els.maintScreen);
    return;
  }

  applySiteChrome();
  await renderRoute();
  startAssistantSystems();

  onAuthStateChanged(auth, async (user) => {
    const nextUid = user?.uid || null;
    const isFirstGuestBoot = lastSyncedUid === undefined && nextUid === null;
    lastSyncedUid = nextUid;
    authResolved = true;

    await syncUserSession(user);
    syncHeaderAccountUI();
    if (nextUid) loadRemoteAssistantPrefs(nextUid);

    // عند تسجيل الخروج تُغلق محادثة المساعد فوراً (للمسجلين فقط)
    if (!nextUid && assistantWidgetMounted) {
      cleanupWidget();
      assistantWidgetMounted = false;
    }

    const { page } = parseCurrentRoute();
    if (isFirstGuestBoot && page !== "assistant") return;
    if (page === "account" || page === "book" || page === "subscriptions" || page === "home" || page === "assistant") {
      renderRoute();
    }
  });
}

bootstrap();
