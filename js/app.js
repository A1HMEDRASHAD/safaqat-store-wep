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
  ensureDistributors
} from "./core/store.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  openModal,
  closeModal,
  renderMorphingDock
} from "./core/ui.js";

import * as HomeView from "./modules/home-view.js";
import * as CatalogView from "./modules/catalog-view.js";
import * as BookDetail from "./modules/book-detail.js";
import * as AuthorsView from "./modules/authors-view.js";
import * as OffersEvents from "./modules/offers-events.js";
import * as SubscriptionsView from "./modules/subscriptions-view.js";
import * as AccountHub from "./modules/account-hub.js";

// 1. إقلاع فوري من التخزين المحلي بصفر انتظار
hydrateFromCache();

// 2. تسجيل Service Worker لتطبيق الويب PWA
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

let deferredPwaPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPwaPrompt = e;
  if (!sessionStorage.getItem("safaqat_store_pwa_dismissed")) {
    document.getElementById("pwa-nudge-wrap")?.classList.remove("hidden");
  }
});

const FOOTER_SOCIAL_ICONS = {
  facebook: "facebook",
  instagram: "instagram",
  x: "twitter",
  tiktok: "clapperboard",
  youtube: "youtube",
  telegram: "send"
};

let nudgeDismissed = false;
let currentRouteKey = "home";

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
  window.history.pushState({}, "", nextUrl);
  renderRoute();
}

function parseCurrentRoute() {
  // دعم الروابط النظيفة (?p=...) وكذلك روابط الهاش القديمة (#/...)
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
      <p class="text-muted">${escapeHtml(reasonText)}</p>
      <button type="button" id="btn-modal-google-signin" class="btn btn-primary btn-lg btn-block">
        <i data-lucide="log-in"></i><span>المتابعة عبر حساب Google</span>
      </button>
    `
  });

  document.getElementById("btn-modal-google-signin").onclick = async () => {
    try {
      await loginWithGoogle();
      closeModal();
      showToast("أهلاً بك! تم تسجيل الدخول بنجاح.", "success");
    } catch (err) {
      showToast(err?.message || "تعذر إتمام الدخول.", "danger");
    }
  };
}

async function openOfficialPage(pageId) {
  const titles = {
    about: "عن الدار والمنصة",
    privacy: "سياسة الخصوصية",
    terms: "شروط الاستخدام",
    shipping: "سياسة الشحن والاستبدال"
  };
  const snap = await getDoc(doc(db, "pages", pageId)).catch(() => null);
  const data = snap?.exists() ? snap.data() : null;

  openModal({
    title: data?.title || titles[pageId] || "صفحة رسمية",
    icon: "file-text",
    size: "lg",
    bodyHtml: `
      <div style="white-space:pre-line;line-height:1.9;color:var(--text-secondary);">
        ${escapeHtml(data?.content || "جاري تحديث محتوى هذه الصفحة من إدارة الدار.")}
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
  const logoSrc = b.logoUrl || "./assets/logo.png";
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
    els.announcementLink.href = s.announcementBar.linkUrl || buildCleanUrl("offers");
    if (s.announcementBar.linkUrl?.startsWith("http")) els.announcementLink.target = "_blank";
    else els.announcementLink.removeAttribute("target");
    els.announcementBar.classList.remove("hidden");
  } else {
    els.announcementBar.classList.add("hidden");
  }

  // بطاقة المطور القابلة للنقر فوق سطر الحقوق (تُضبط من استوديو المطور)
  const dev = b.developerCredit || {};
  if (dev.enabled && dev.name) {
    const tag = dev.url ? "a" : "div";
    const attrs = dev.url ? `href="${escapeHtml(dev.url)}" target="_blank" rel="noopener"` : "";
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

  const socials = Object.entries(s.socialLinks || {}).filter(([, url]) => Boolean(url));
  els.footerSocials.innerHTML = socials.map(([k, url]) => `
    <a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="icon-only-btn" aria-label="${escapeHtml(k)}">
      <i data-lucide="${FOOTER_SOCIAL_ICONS[k] || "globe"}"></i>
    </a>
  `).join("");
  refreshIcons(els.footerSocials);

  syncHeaderAccountUI();
}

function restoreMainDock() {
  const vis = Store.settings.visibility || {};
  const items = [
    { id: "home", icon: "home", label: "الرئيسية", visible: true },
    { id: "catalog", icon: "book-open", label: Store.labels.booksSection, visible: true },
    { id: "authors", icon: "feather", label: Store.labels.authorsSection, visible: vis.authors !== false },
    { id: "offers", icon: "gift", label: Store.labels.offersSection, visible: vis.offers !== false },
    { id: "events", icon: "calendar-days", label: Store.labels.eventsSection, visible: vis.events !== false },
    { id: "distribution", icon: "store", label: Store.labels.distributionSection, visible: vis.distribution !== false }
  ]
    .filter((i) => i.visible)
    .slice(0, 5) // أقصى 5 أيقونات نظيفة متوازنة
    .map((i) => ({ ...i, onClick: () => navigate(i.id) }));

  renderMorphingDock(items, { activeId: currentRouteKey, mode: "main" });
}

function setContextualDock(items) {
  renderMorphingDock(items, { mode: "contextual" });
}

function syncHeaderAccountUI() {
  const count = getCartTotalCount();
  if (count > 0) {
    els.headerCartBadge.textContent = count > 99 ? "99+" : String(count);
    els.headerCartBadge.classList.remove("hidden");
  } else {
    els.headerCartBadge.classList.add("hidden");
  }

  if (Store.user?.photoURL) {
    els.headerUserAvatar.src = Store.user.photoURL;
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
    els.cartNudgeText.textContent = `عندك (${count}) منتج مستنيك في السلة — كمّل طلبك دلوقتي قبل ما تخلص النسخ!`;
  }
}

/* ============================================================================
 * البحث الذكي الخوارزمي المنبثق (يفهم الكتب، المؤلفين، الهاشتاجات، الباكجات، والمكتبات)
 * ========================================================================== */

function openSmartSearch() {
  els.searchOverlay.classList.remove("hidden");
  els.searchInput.value = "";
  els.searchInput.focus();
  renderSmartSearchResults();
  Promise.all([ensureAllAuthors(), ensureBundles(), ensureDistributors()]).catch(() => {});
}

function closeSmartSearch() {
  els.searchOverlay.classList.add("hidden");
}

function renderSmartSearchResults() {
  const q = els.searchInput.value.trim().toLowerCase();
  if (q.length < 2) {
    const popularTags = Store.tagsIndex.slice(0, 10);
    els.searchResults.innerHTML = `
      <div style="padding:14px;">
        <p class="text-muted" style="font-size:0.86rem;margin-bottom:10px;">اكتب حرفين بس وهتلاقي الكتب والمؤلفين والهاشتاجات فوراً:</p>
        ${popularTags.length > 0 ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${popularTags.map((t) => `<button type="button" class="hashtag-btn" data-sr-tag="${escapeHtml(t)}"># ${escapeHtml(t)}</button>`).join("")}
          </div>
        ` : ""}
      </div>
    `;
    els.searchResults.querySelectorAll("[data-sr-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeSmartSearch();
        navigate(`catalog?tag=${encodeURIComponent(btn.getAttribute("data-sr-tag"))}`);
      });
    });
    return;
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const pool = [];

  Store.books.forEach((b) => {
    pool.push({
      route: `book/${b.id}`,
      title: b.title || "",
      subtitle: `كتاب • ${b.authorName || ""} ${b.category ? `• ${b.category}` : ""}`,
      image: b.coverUrl || "",
      hay: `${b.title || ""} ${b.authorName || ""} ${b.category || ""} ${b.branchName || ""} ${(b.tags || []).join(" ")} ${b.isbn || ""}`.toLowerCase()
    });
  });

  Store.authors.forEach((a) => {
    pool.push({
      route: `author/${a.id}`,
      title: a.name || "",
      subtitle: "مؤلف لدى الدار",
      image: a.avatarUrl || "",
      hay: `${a.name || ""} ${a.bio || ""}`.toLowerCase()
    });
  });

  Store.tagsIndex.forEach((t) => {
    pool.push({
      route: `catalog?tag=${encodeURIComponent(t)}`,
      title: `# ${t}`,
      subtitle: "هاشتاج — اضغط لعرض كل الكتب تحته",
      hay: `${t} #${t}`.toLowerCase()
    });
  });

  Store.bundles.forEach((bnd) => {
    pool.push({
      route: "offers",
      title: bnd.title || "",
      subtitle: "باكج عرض موفّر",
      image: bnd.coverUrl || "",
      hay: `${bnd.title || ""} ${bnd.description || ""}`.toLowerCase()
    });
  });

  Store.distributors.forEach((dp) => {
    pool.push({
      route: "distribution",
      title: dp.name || "",
      subtitle: `نقطة توزيع • ${dp.country || ""} - ${dp.region || ""}`,
      hay: `${dp.name || ""} ${dp.country || ""} ${dp.region || ""} ${dp.address || ""}`.toLowerCase()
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
    els.searchResults.innerHTML = `<div class="empty-state" style="padding:24px;"><p>ملقيناش نتائج لـ «${escapeHtml(q)}»</p></div>`;
    return;
  }

  els.searchResults.innerHTML = matches.map(({ item }, idx) => `
    <div class="smart-item" data-sr-i="${idx}">
      ${item.image
        ? `<img class="smart-item-thumb" src="${escapeHtml(item.image)}" alt="" />`
        : `<div class="smart-item-thumb">${escapeHtml((item.title || "ص").charAt(0))}</div>`
      }
      <div class="smart-item-info">
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.subtitle)}</small>
      </div>
    </div>
  `).join("");

  els.searchResults.querySelectorAll("[data-sr-i]").forEach((row) => {
    row.addEventListener("click", () => {
      const chosen = matches[Number(row.getAttribute("data-sr-i"))]?.item;
      closeSmartSearch();
      if (chosen) navigate(chosen.route);
    });
  });
}

async function renderRoute() {
  AccountHub.cleanup();
  SubscriptionsView.cleanup();

  const { page, id, params } = parseCurrentRoute();
  const ctx = {
    navigate,
    promptLogin,
    openOfficialPage,
    setContextualDock,
    restoreMainDock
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
      tab: params.get("tab") || undefined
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
  } else if (page === "distribution") {
    currentRouteKey = "distribution";
    restoreMainDock();
    await OffersEvents.renderDistribution(els.storeView, ctx);
  } else if (page === "subscriptions") {
    currentRouteKey = "home";
    setContextualDock([
      { id: "back", icon: "arrow-right", label: "رجوع", onClick: () => navigate("home") },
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
  } else {
    currentRouteKey = "home";
    restoreMainDock();
    await HomeView.render(els.storeView, ctx);
  }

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
els.searchOverlay?.addEventListener("click", (e) => { if (e.target === els.searchOverlay) closeSmartSearch(); });
els.searchInput?.addEventListener("input", renderSmartSearchResults);

document.getElementById("btn-nudge-open-cart")?.addEventListener("click", () => navigate("account/cart"));
document.getElementById("btn-nudge-dismiss")?.addEventListener("click", () => {
  nudgeDismissed = true;
  els.cartNudgeWrap.classList.add("hidden");
});

document.getElementById("btn-pwa-install")?.addEventListener("click", async () => {
  if (!deferredPwaPrompt) return;
  deferredPwaPrompt.prompt();
  const res = await deferredPwaPrompt.userChoice;
  if (res?.outcome === "accepted") showToast("اتثبّت متجر صفقات على جهازك!", "success");
  deferredPwaPrompt = null;
  document.getElementById("pwa-nudge-wrap")?.classList.add("hidden");
});
document.getElementById("btn-pwa-dismiss")?.addEventListener("click", () => {
  sessionStorage.setItem("safaqat_store_pwa_dismissed", "1");
  document.getElementById("pwa-nudge-wrap")?.classList.add("hidden");
});

document.querySelectorAll("[data-open-page]").forEach((btn) => {
  btn.addEventListener("click", () => openOfficialPage(btn.getAttribute("data-open-page")));
});

window.addEventListener("popstate", renderRoute);
window.addEventListener("hashchange", renderRoute);
subscribeStore(() => syncHeaderAccountUI());

// تشغيل فوري من الكاش ثم تحديث حي من Firestore
async function bootstrap() {
  applySiteChrome();
  refreshIcons(els.storeShell);

  // إقلاع لحظي بالبيانات المخبأة محلياً بصفر انتظار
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

  onAuthStateChanged(auth, async (user) => {
    await syncUserSession(user);
    syncHeaderAccountUI();
    const { page } = parseCurrentRoute();
    if (page === "account" || page === "book" || page === "subscriptions" || page === "home") {
      renderRoute();
    }
  });
}

bootstrap();
