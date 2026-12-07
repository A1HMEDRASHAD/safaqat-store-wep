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
  loadInitialCatalog,
  syncUserSession,
  getCartTotalCount
} from "./core/store.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  openModal,
  closeModal,
  attachSmartSearch
} from "./core/ui.js";

import * as HomeView from "./modules/home-view.js";
import * as CatalogView from "./modules/catalog-view.js";
import * as BookDetail from "./modules/book-detail.js";
import * as AuthorsView from "./modules/authors-view.js";
import * as OffersEvents from "./modules/offers-events.js";
import * as AccountHub from "./modules/account-hub.js";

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
let catalogReady = false;

const els = {
  bootLoader: document.getElementById("boot-loader"),
  maintScreen: document.getElementById("maintenance-screen"),
  maintMessage: document.getElementById("maintenance-message"),
  storeShell: document.getElementById("store-shell"),
  announcementBar: document.getElementById("announcement-bar"),
  announcementLink: document.getElementById("announcement-link"),
  announcementText: document.getElementById("announcement-text"),
  bannerLogoImg: document.getElementById("banner-logo-img"),
  bannerLogoFallback: document.getElementById("banner-logo-fallback"),
  headerUserAvatar: document.getElementById("header-user-avatar"),
  headerUserIcon: document.getElementById("header-user-icon"),
  headerCartBadge: document.getElementById("header-cart-badge"),
  cartNudgeWrap: document.getElementById("cart-nudge-wrap"),
  cartNudgeText: document.getElementById("cart-nudge-text"),
  storeView: document.getElementById("store-view"),
  storeDock: document.getElementById("store-dock"),
  footerSiteName: document.getElementById("footer-site-name"),
  footerSocials: document.getElementById("footer-socials")
};

function navigate(path) {
  const clean = String(path || "home").replace(/^#?\/?/, "");
  const nextHash = `#/${clean}`;
  if (window.location.hash === nextHash) {
    renderRoute();
  } else {
    window.location.hash = nextHash;
  }
}

function promptLogin(reasonText = "سجّل دخولك للاستفادة من كافة المزايا السحابية.") {
  openModal({
    title: "تسجيل الدخول أو إنشاء حساب",
    icon: "user-round",
    bodyHtml: `
      <p class="text-muted">${escapeHtml(reasonText)}</p>
      <button type="button" id="btn-modal-google-signin" class="btn btn-primary btn-lg btn-block">
        <i data-lucide="log-in"></i>
        <span>المتابعة عبر حساب Google</span>
      </button>
    `
  });

  document.getElementById("btn-modal-google-signin").onclick = async () => {
    try {
      await loginWithGoogle();
      closeModal();
      showToast("مرحباً بك! تم تسجيل الدخول بنجاح.", "success");
    } catch (err) {
      showToast(err?.message || "تعذر إتمام تسجيل الدخول.", "danger");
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
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";

  // الشعار المتكيف في البانر (يعتمد الشعار المرفوع من لوحة التحكم، وإلا شعار assets/logo.png الافتراضي)
  const logoSrc = s.logoUrl || "./assets/logo.png";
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
    els.announcementLink.href = s.announcementBar.linkUrl || "#/offers";
    if (s.announcementBar.linkUrl && s.announcementBar.linkUrl.startsWith("http")) {
      els.announcementLink.target = "_blank";
    } else {
      els.announcementLink.removeAttribute("target");
    }
    els.announcementBar.classList.remove("hidden");
  } else {
    els.announcementBar.classList.add("hidden");
  }

  // تذييل الموقع وحسابات التواصل الاجتماعي (أيقونات فقط)
  els.footerSiteName.textContent = siteName;
  const socials = Object.entries(s.socialLinks || {}).filter(([, url]) => Boolean(url));
  els.footerSocials.innerHTML = socials.map(([key, url]) => `
    <a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="icon-only-btn" aria-label="${escapeHtml(key)}">
      <i data-lucide="${FOOTER_SOCIAL_ICONS[key] || "globe"}"></i>
    </a>
  `).join("");
  refreshIcons(els.footerSocials);

  renderDock();
  syncHeaderAccountUI();
}

/**
 * شريط التنقل السفلي العائم — أيقونات معبّرة فقط بدون نصوص
 */
function renderDock() {
  const vis = Store.settings.visibility || {};
  const items = [
    { id: "home", icon: "home", label: "الرئيسية", visible: true },
    { id: "catalog", icon: "book-open", label: Store.labels.booksSection, visible: true },
    { id: "authors", icon: "feather", label: Store.labels.authorsSection, visible: vis.authors !== false },
    { id: "offers", icon: "gift", label: Store.labels.offersSection, visible: vis.offers !== false },
    { id: "events", icon: "calendar-days", label: Store.labels.eventsSection, visible: vis.events !== false }
  ].filter((i) => i.visible);

  els.storeDock.innerHTML = items.map((item) => `
    <button
      type="button"
      class="dock-icon-btn ${currentRouteKey === item.id ? "active" : ""}"
      data-dock-route="${item.id}"
      aria-label="${escapeHtml(item.label)}"
      title="${escapeHtml(item.label)}"
    >
      <i data-lucide="${item.icon}"></i>
    </button>
  `).join("");

  els.storeDock.querySelectorAll("[data-dock-route]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.getAttribute("data-dock-route")));
  });

  refreshIcons(els.storeDock);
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

  // شريط تشجيع إتمام السلة
  const showNudge = count > 0 && !nudgeDismissed && currentRouteKey !== "account";
  els.cartNudgeWrap.classList.toggle("hidden", !showNudge);
  if (showNudge) {
    els.cartNudgeText.textContent = `لديك (${count}) منتج بانتظارك في السلة — أتمم طلبك الآن قبل نفاد النسخ.`;
  }
}

function bindSmartBannerSearch() {
  const inputEl = document.getElementById("smart-global-search");
  const dropdownEl = document.getElementById("smart-global-dropdown");

  attachSmartSearch({
    inputEl,
    dropdownEl,
    getItems: () => {
      const list = [];
      Store.books.forEach((b) => {
        list.push({
          route: `book/${b.id}`,
          title: b.title,
          subtitle: `كتاب — ${b.authorName || ""}`,
          image: b.coverUrl || "",
          keywords: `${b.category || ""} ${(b.tags || []).join(" ")} ${b.isbn || ""}`
        });
      });
      if (Store.settings.visibility?.authors !== false) {
        Store.authors.forEach((a) => {
          list.push({
            route: `author/${a.id}`,
            title: a.name,
            subtitle: "مؤلف",
            image: a.avatarUrl || ""
          });
        });
      }
      if (Store.settings.visibility?.offers !== false) {
        Store.bundles.forEach((bnd) => {
          list.push({
            route: "offers",
            title: bnd.title,
            subtitle: "باكج عرض خاص",
            image: bnd.coverUrl || ""
          });
        });
      }
      return list;
    },
    onSelect: (chosen) => {
      inputEl.value = "";
      navigate(chosen.route);
    },
    emptyText: "لا توجد كتب أو مؤلفون مطابقون"
  });
}

async function renderRoute() {
  if (!catalogReady) return;

  const rawHash = (window.location.hash || "#/home").replace(/^#\/?/, "");
  const [pathPart, queryPart] = rawHash.split("?");
  const params = new URLSearchParams(queryPart || "");
  const segments = pathPart.split("/").filter(Boolean);
  const route = segments[0] || "home";
  const arg = segments[1] ? decodeURIComponent(segments[1]) : "";

  const ctx = {
    navigate,
    promptLogin,
    openOfficialPage
  };

  window.scrollTo({ top: 0, behavior: "smooth" });

  if (route === "catalog") {
    currentRouteKey = "catalog";
    await CatalogView.render(els.storeView, ctx);
  } else if (route === "book" && arg) {
    currentRouteKey = "catalog";
    await BookDetail.render(els.storeView, { ...ctx, id: arg, autoOpenApp: params.get("openApp") === "1" });
  } else if (route === "authors") {
    currentRouteKey = "authors";
    await AuthorsView.renderList(els.storeView, ctx);
  } else if (route === "author" && arg) {
    currentRouteKey = "authors";
    await AuthorsView.renderDetail(els.storeView, { ...ctx, id: arg });
  } else if (route === "offers") {
    currentRouteKey = "offers";
    await OffersEvents.renderOffers(els.storeView, ctx);
  } else if (route === "events") {
    currentRouteKey = "events";
    await OffersEvents.renderEvents(els.storeView, ctx);
  } else if (route === "account") {
    currentRouteKey = "account";
    await AccountHub.render(els.storeView, { ...ctx, initialTab: arg || null });
  } else {
    currentRouteKey = "home";
    await HomeView.render(els.storeView, ctx);
  }

  renderDock();
  syncHeaderAccountUI();
}

// ربط أحداث الواجهة الثابتة
document.getElementById("btn-account-hub")?.addEventListener("click", () => navigate("account"));
document.getElementById("btn-nudge-open-cart")?.addEventListener("click", () => navigate("account/cart"));
document.getElementById("btn-nudge-dismiss")?.addEventListener("click", () => {
  nudgeDismissed = true;
  els.cartNudgeWrap.classList.add("hidden");
});

document.querySelectorAll("[data-open-page]").forEach((btn) => {
  btn.addEventListener("click", () => openOfficialPage(btn.getAttribute("data-open-page")));
});

window.addEventListener("hashchange", renderRoute);
subscribeStore(() => syncHeaderAccountUI());

// تشغيل المنظومة
async function bootstrap() {
  await loadInitialCatalog();
  catalogReady = true;

  if (Store.runtime.maintenanceMode) {
    els.maintMessage.textContent = Store.runtime.maintenanceMessage || "نعود قريباً.";
    els.bootLoader.classList.add("hidden");
    els.maintScreen.classList.remove("hidden");
    refreshIcons(els.maintScreen);
    return;
  }

  applySiteChrome();
  bindSmartBannerSearch();

  els.bootLoader.classList.add("hidden");
  els.storeShell.classList.remove("hidden");
  refreshIcons(els.storeShell);

  await renderRoute();

  onAuthStateChanged(auth, async (user) => {
    await syncUserSession(user);
    syncHeaderAccountUI();
    if (currentRouteKey === "account" || window.location.hash.startsWith("#/book/")) {
      renderRoute();
    }
  });
}

bootstrap();
