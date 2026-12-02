/* ==========================================================================
   دار صفقات كتابية — محرك المتجر العام الرسمي (safaqat-store)
   Firebase v10 (Auth + Firestore) + مفاتيح التشغيل التدريجي + الألوان والمصطلحات الحية
   + السلة والشحن بالموقع الجغرافي الإلزامي (GPS / Google Maps) + واتساب + التقييمات + SEO
   ========================================================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  query,
  where,
  arrayUnion,
  increment,
  serverTimestamp,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

/* ==========================================================================
   1. التهيئة التأسيسية والقيم الافتراضية الموحدة مع لوحة التحكم
   ========================================================================== */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAI6_5EC1Z5dRZ0TKAhOv038KrvmjQyogI",
  authDomain: "safaqat-kitabiya.firebaseapp.com",
  projectId: "safaqat-kitabiya",
  storageBucket: "safaqat-kitabiya.firebasestorage.app"
};

const DEFAULT_BRIDGE_URL = "https://safaqat-bridge.a1hmedrashad.workers.dev";
const CART_STORAGE_KEY = "safaqat_store_cart_v1";

const DEFAULT_FEATURES = {
  whatsappCheckout: true,
  directPayment: false,
  cod: false,
  digitalBooks: false
};

const DEFAULT_THEME = {
  brand: "#144a3f",
  accent: "#b88435",
  ink: "#1d1914",
  inkSec: "#574e42",
  bg: "#f6f1e7",
  bgAlt: "#eae1d1",
  orb1: "#c8923e",
  orb2: "#176152",
  orb3: "#e4bf84",
  glassAlpha: 62,
  animatedBg: true
};

const DEFAULT_TERMS = {
  navStore: "الإصدارات والكتب",
  navAuthors: "مؤلفو الدار",
  navDigital: "المكتبة الرقمية",
  navEvents: "الفعاليات والمعارض",
  btnAddCart: "أضف إلى السلة",
  btnWhatsappOrder: "تأكيد الطلب والمتابعة عبر واتساب",
  sectionFeatured: "مختارات الدار",
  sectionLatest: "أحدث الإصدارات",
  whatsappNotice: "تأكيد طلبك عبر واتساب يسرّع من اعتماد الفاتورة وتجهيز طلبك وإيصاله إليك، وتبقى فاتورتك محفوظة في حسابك بالموقع لمتابعة حالتها.",
  reviewPolicy: "نرحب برأيك الأدبي البناء؛ يُرجى الالتزام بلغة محترمة وموضوعية. تحتفظ الإدارة بحق إخفاء التقييمات المسيئة أو تقييد الحساب المخالف.",
  locationHint: "مطلوب لإيصال طلبك بدقة: اضغط «تحديد موقعي الحالي» أو الصق رابط موقع التوصيل من خرائط جوجل (Google Maps)."
};

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

/* ==========================================================================
   2. الحالة المركزية للمتجر (State)
   ========================================================================== */

const state = {
  user: null,
  userDoc: null,
  userSub: null,
  userOrders: [],
  userTickets: [],
  store: {},
  bridgeUrl: DEFAULT_BRIDGE_URL,
  sections: [],
  products: [],
  authors: [],
  plans: [],
  reviews: [],
  events: [],
  pages: [],
  cart: [],
  appliedCoupon: null,
  activeView: "home",
  activeBookId: null,
  activeAuthorId: null,
  activePageSlug: null
};

/* ==========================================================================
   3. أدوات مساعدة عامة (DOM / تنسيق / أمان / عملة)
   ========================================================================== */

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function cleanPhone(phone) {
  const digits = String(phone || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  return digits.startsWith("00") ? digits.slice(2) : digits;
}

function toDateObj(val) {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val.toDate === "function") return val.toDate();
  if (typeof val.seconds === "number") return new Date(val.seconds * 1000);
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateAr(val, includeTime = false) {
  const d = toDateObj(val);
  if (!d) return "—";
  try {
    return new Intl.DateTimeFormat("ar-SA", {
      year: "numeric",
      month: "short",
      day: "numeric",
      ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {})
    }).format(d);
  } catch {
    return d.toISOString().split("T")[0];
  }
}

function getCurrency() {
  return state.store?.currency || "ر.س";
}

function formatPrice(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n <= 0) return "مجاني";
  return `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${getCurrency()}`;
}

function getEffectivePrice(product) {
  if (!product) return 0;
  const sale = Number(product.salePrice);
  if (Number.isFinite(sale) && sale > 0) return sale;
  const base = Number(product.price);
  return Number.isFinite(base) && base > 0 ? base : 0;
}

function getFeatures() {
  const merged = { ...DEFAULT_FEATURES, ...(state.store?.features || {}) };
  if (!merged.whatsappCheckout && !merged.directPayment && !merged.cod) {
    merged.whatsappCheckout = true;
  }
  return merged;
}

function isDigitalEnabled() {
  return Boolean(getFeatures().digitalBooks);
}

function getTerms() {
  return { ...DEFAULT_TERMS, ...(state.store?.terms || {}) };
}

function isSubActive(sub) {
  if (!sub || sub.active !== true) return false;
  if (sub.lifetime === true) return true;
  const exp = toDateObj(sub.expiresAt);
  return exp ? exp.getTime() > Date.now() : false;
}

function isValidMapsUrl(urlStr) {
  const raw = String(urlStr || "").trim();
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function showToast(title, message = "", type = "info", duration = 4200) {
  const container = $("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <div>
      <div class="toast-title">${escapeHtml(title)}</div>
      ${message ? `<div class="toast-msg">${escapeHtml(message)}</div>` : ""}
    </div>
    <button type="button" class="toast-close" aria-label="إغلاق">✕</button>
  `;

  const close = () => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(-8px)";
    toast.style.transition = "all 0.2s ease";
    setTimeout(() => toast.remove(), 200);
  };

  toast.querySelector(".toast-close").addEventListener("click", close);
  container.appendChild(toast);
  if (duration > 0) setTimeout(close, duration);
}

function setBtnLoading(btn, loading, loadingText = "جاري التنفيذ...") {
  if (!btn) return;
  if (loading) {
    btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner" style="width:15px;height:15px;border-width:2px;"></span><span>${escapeHtml(loadingText)}</span>`;
  } else {
    btn.disabled = false;
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}

/* ==========================================================================
   4. الهوية، الألوان الحية، المصطلحات، ومفاتيح التشغيل، و SEO
   ========================================================================== */

function applyThemeUI(themeObj = {}) {
  const t = { ...DEFAULT_THEME, ...(themeObj || {}) };
  const root = document.documentElement;
  const alphaNum = Math.min(88, Math.max(35, Number(t.glassAlpha) || 62));

  root.style.setProperty("--brand", t.brand);
  root.style.setProperty("--accent", t.accent);
  root.style.setProperty("--ink-primary", t.ink);
  root.style.setProperty("--ink-secondary", t.inkSec);
  root.style.setProperty("--bg-ivory", t.bg);
  root.style.setProperty("--bg-parchment", t.bgAlt);
  root.style.setProperty("--orb-1", t.orb1);
  root.style.setProperty("--orb-2", t.orb2);
  root.style.setProperty("--orb-3", t.orb3);
  root.style.setProperty("--glass-alpha", (alphaNum / 100).toFixed(2));

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", t.bg);
  document.body.classList.toggle("no-animated-bg", t.animatedBg === false);
}

function applyTermsUI() {
  const terms = getTerms();
  $$("[data-term]").forEach((el) => {
    const key = el.dataset.term;
    if (terms[key]) {
      el.textContent = terms[key];
    }
  });
}

function applyFeatureFlagsUI() {
  const digitalOn = isDigitalEnabled();
  $$('[data-feature="digital"]').forEach((el) => {
    el.classList.toggle("hidden", !digitalOn);
  });

  if (!digitalOn && state.activeView === "digital") {
    switchView("home", false);
  }
}

function applyBrandingUI() {
  const s = state.store || {};
  const name = s.storeName || "دار صفقات كتابية";
  const heroTitle = s.heroTitle || name;
  const tagline = s.tagline || "حيث تلتقي الفكرة بجمال النشر — تصفّح أحدث الروايات والكتب الأدبية واطلبها بكل سلاسة.";
  const logoUrl = String(s.logoUrl || "").trim();

  if ($("topbar-store-name")) $("topbar-store-name").textContent = name;
  if ($("topbar-store-tagline")) $("topbar-store-tagline").textContent = s.tagline ? s.tagline.slice(0, 42) : "للنشر والتوزيع";
  if ($("hero-store-title")) $("hero-store-title").textContent = heroTitle;
  if ($("hero-store-tagline")) $("hero-store-tagline").textContent = tagline;
  if ($("footer-store-name")) $("footer-store-name").textContent = name;
  if ($("footer-store-tagline")) $("footer-store-tagline").textContent = tagline;
  if ($("footer-copy")) $("footer-copy").textContent = `© ${new Date().getFullYear()} ${name} — جميع الحقوق محفوظة.`;

  const slots = [
    { img: $("store-logo-img"), fallback: $("store-brand-text") },
    { img: $("hero-logo-img"), fallback: $("hero-brand-fallback") }
  ];

  slots.forEach(({ img, fallback }) => {
    if (!img || !fallback) return;
    if (logoUrl) {
      img.src = logoUrl;
      img.classList.remove("hidden");
      fallback.classList.add("hidden");
    } else {
      img.removeAttribute("src");
      img.classList.add("hidden");
      fallback.classList.remove("hidden");
    }
  });

  // رابط تحميل تطبيق القراءة عند توفره
  const appUrl = String(s.appDownloadUrl || "").trim();
  ["home-app-download", "digital-app-link"].forEach((id) => {
    const link = $(id);
    if (!link) return;
    if (appUrl && isDigitalEnabled()) {
      link.href = appUrl;
      link.classList.remove("hidden");
    } else {
      link.classList.add("hidden");
    }
  });

  applyThemeUI({
    ...(s.theme || {}),
    animatedBg: s.theme?.animatedBg ?? s.animatedBg ?? true
  });
  applyTermsUI();
  applyFeatureFlagsUI();
  updateSeoMeta();
}

function updateSeoMeta({ title, description, image, url, schema } = {}) {
  const s = state.store || {};
  const baseTitle = s.metaTitle || `${s.storeName || "دار صفقات كتابية"} | المتجر الرسمي والإصدارات`;
  const baseDesc = s.metaDesc || s.tagline || "دار صفقات كتابية للنشر والتوزيع — أحدث الروايات والكتب الأدبية.";
  const baseImg = s.ogImageUrl || s.logoUrl || "";
  const baseUrl = s.siteUrl || s.storeUrl || window.location.origin;

  const finalTitle = title || baseTitle;
  const finalDesc = description || baseDesc;
  const finalImg = image || baseImg;
  const finalUrl = url || window.location.href;

  document.title = finalTitle;
  $("meta-desc")?.setAttribute("content", finalDesc);
  if (s.keywords) $("meta-keywords")?.setAttribute("content", s.keywords);
  if (s.gscCode) $("meta-gsc")?.setAttribute("content", s.gscCode);

  $("og-title")?.setAttribute("content", finalTitle);
  $("og-desc")?.setAttribute("content", finalDesc);
  if (finalImg) $("og-image")?.setAttribute("content", finalImg);
  $("og-url")?.setAttribute("content", finalUrl);
  $("canonical-link")?.setAttribute("href", finalUrl);

  const defaultSchema = {
    "@context": "https://schema.org",
    "@type": "BookStore",
    "name": s.storeName || "دار صفقات كتابية",
    "url": baseUrl,
    "description": baseDesc,
    ...(finalImg ? { "image": finalImg } : {})
  };

  const jsonld = $("jsonld-schema");
  if (jsonld) {
    jsonld.textContent = JSON.stringify(schema || defaultSchema);
  }
}

/* ==========================================================================
   5. النوافذ المنبثقة (Modals)
   ========================================================================== */

function openModal(modalId) {
  const backdrop = $("modal-backdrop");
  if (!backdrop) return;
  $$(".modal-dialog", backdrop).forEach((d) => d.classList.add("hidden"));
  const target = $(modalId);
  if (!target) return;
  backdrop.classList.remove("hidden");
  backdrop.setAttribute("aria-hidden", "false");
  target.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeAllModals() {
  const backdrop = $("modal-backdrop");
  if (!backdrop) return;
  $$(".modal-dialog", backdrop).forEach((d) => d.classList.add("hidden"));
  backdrop.classList.add("hidden");
  backdrop.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  updateSeoMeta();
}

/* ==========================================================================
   6. جلب البيانات العامة من Firestore
   ========================================================================== */

async function safeGetCollection(name) {
  try {
    const snap = await getDocs(collection(db, name));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn(`تعذر جلب ${name}:`, err.message);
    return [];
  }
}

function getVisibleProducts() {
  const digitalOn = isDigitalEnabled();
  return state.products.filter((p) => {
    if (p.trashed === true || p.published === false) return false;
    // عند إغلاق مفتاح الكتب الرقمية لا نعرض الأعمال الرقمية الصرفة
    if (!digitalOn && p.paperAvailable === false) return false;
    return true;
  });
}

function getProductReviews(productId) {
  return state.reviews.filter((r) => r.productId === productId && r.hidden !== true);
}

function getProductRatingStats(product) {
  const visible = getProductReviews(product.id);
  if (visible.length > 0) {
    const sum = visible.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
    return {
      avg: Number((sum / visible.length).toFixed(1)),
      count: visible.length
    };
  }
  return {
    avg: Number(product.ratingAvg) || 0,
    count: Number(product.ratingCount) || 0
  };
}

async function loadPublicStoreData() {
  try {
    const [storeSnap, sections, products, authors, plans, reviews, events, pages] = await Promise.all([
      getDoc(doc(db, "settings", "store")).catch(() => null),
      safeGetCollection("sections"),
      safeGetCollection("products"),
      safeGetCollection("authors"),
      safeGetCollection("plans"),
      safeGetCollection("reviews"),
      safeGetCollection("events"),
      safeGetCollection("pages")
    ]);

    state.store = storeSnap && storeSnap.exists() ? storeSnap.data() : {};
    state.sections = sections
      .filter((s) => s.visible !== false)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));

    state.products = products
      .filter((p) => p.trashed !== true && p.published !== false)
      .sort((a, b) => (toDateObj(b.createdAt)?.getTime() || 0) - (toDateObj(a.createdAt)?.getTime() || 0));

    state.authors = authors
      .filter((a) => a.visible !== false)
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ar"));

    state.plans = plans
      .filter((p) => p.active !== false)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));

    state.reviews = reviews
      .filter((r) => r.hidden !== true)
      .sort((a, b) => (toDateObj(b.createdAt)?.getTime() || 0) - (toDateObj(a.createdAt)?.getTime() || 0));

    state.events = events
      .filter((e) => e.published !== false)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    state.pages = pages
      .filter((pg) => pg.published !== false)
      .sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "ar"));

    applyBrandingUI();
    renderAllStoreViews();
    handleInitialRoute();
  } catch (err) {
    console.error("خطأ في تحميل المتجر:", err);
    showToast("تعذّر التحميل", "حدث خلل أثناء جلب بيانات المتجر، يُرجى تحديث الصفحة.", "error");
  } finally {
    $("store-loader")?.classList.add("hidden");
    $("store-main")?.classList.remove("hidden");
  }
}

/* ==========================================================================
   7. دوال بناء البطاقات والعرض الشامل (Renderers)
   ========================================================================== */

function renderAllStoreViews() {
  renderHome();
  populateCatalogFilters();
  renderCatalog();
  renderAuthorsView();
  renderDigitalView();
  renderEventsView();
  renderFooter();
  renderCartBadge();
  renderAccountView();
}

function buildBookCardHtml(p) {
  const digitalOn = isDigitalEnabled();
  const paperAvail = p.paperAvailable !== false;
  const digitalAvail = digitalOn && Boolean(p.digitalAvailable);
  const effectivePrice = getEffectivePrice(p);
  const hasSale = paperAvail && p.salePrice && Number(p.salePrice) > 0 && Number(p.price) > Number(p.salePrice);
  const rating = getProductRatingStats(p);
  const terms = getTerms();

  const badges = [];
  if (p.featured) badges.push(`<span class="pill-tag pill-accent">مختارات</span>`);
  if (digitalOn) {
    if (paperAvail && digitalAvail) badges.push(`<span class="pill-tag pill-info">ورقي + رقمي</span>`);
    else if (digitalAvail && !paperAvail) badges.push(`<span class="pill-tag pill-info">رقمي</span>`);
  }
  if (hasSale) badges.push(`<span class="pill-tag pill-ok">خصم</span>`);

  const coverHtml = p.coverUrl
    ? `<img src="${escapeHtml(p.coverUrl)}" class="book-cover" alt="${escapeHtml(p.title)}" loading="lazy">`
    : `<div class="book-cover-fallback">${escapeHtml(p.title)}</div>`;

  const priceHtml = paperAvail
    ? `<div class="book-price">
         <strong>${escapeHtml(formatPrice(effectivePrice))}</strong>
         ${hasSale ? `<span class="book-price-old">${escapeHtml(formatPrice(p.price))}</span>` : ""}
       </div>`
    : `<div class="book-price"><strong>${p.freeRead ? "قراءة مجانية" : "ضمن الاشتراك"}</strong></div>`;

  const actionBtn = paperAvail
    ? `<button type="button" class="btn btn-primary btn-xs" data-add-cart="${escapeHtml(p.id)}">${escapeHtml(terms.btnAddCart)}</button>`
    : `<button type="button" class="btn btn-soft btn-xs" data-open-book="${escapeHtml(p.id)}">التفاصيل</button>`;

  return `
    <article class="book-card">
      <div class="book-cover-wrap" data-open-book="${escapeHtml(p.id)}">
        ${coverHtml}
        ${badges.length ? `<div class="book-card-badges">${badges.join("")}</div>` : ""}
      </div>
      <div class="book-card-body">
        <h3 class="book-card-title" data-open-book="${escapeHtml(p.id)}">${escapeHtml(p.title)}</h3>
        <div class="book-card-author">${escapeHtml(p.authorName || p.sectionName || "دار صفقات كتابية")}</div>
        ${rating.count > 0
          ? `<div class="book-card-rating">★ ${rating.avg} <span>(${rating.count})</span></div>`
          : `<div class="book-card-rating" style="opacity:.55;"><span>جديد</span></div>`}
      </div>
      <div class="book-card-footer">
        ${priceHtml}
        ${actionBtn}
      </div>
    </article>`;
}

function buildAuthorCardHtml(a) {
  const booksCount = getVisibleProducts().filter((p) => p.authorId === a.id).length;
  const avatarHtml = a.photoUrl
    ? `<img src="${escapeHtml(a.photoUrl)}" class="author-avatar" alt="${escapeHtml(a.name)}" loading="lazy">`
    : `<div class="author-avatar author-avatar-letter">${escapeHtml((a.name || "م").slice(0, 1))}</div>`;

  return `
    <article class="author-card" data-open-author="${escapeHtml(a.id)}">
      ${avatarHtml}
      <h3 class="author-card-name">${escapeHtml(a.name)}</h3>
      ${a.bio ? `<p class="author-card-bio">${escapeHtml(a.bio)}</p>` : ""}
      <span class="pill-tag pill-info">${booksCount} ${booksCount === 1 ? "إصدار" : "إصدارات"}</span>
    </article>`;
}

/* --- 7.1 الصفحة الرئيسية --- */
function renderHome() {
  const visibleProducts = getVisibleProducts();

  $("home-metric-books").textContent = visibleProducts.length;
  $("home-metric-authors").textContent = state.authors.length;
  $("home-metric-sections").textContent = state.sections.length;

  // شريط الأقسام السريع
  const strip = $("home-sections-strip");
  if (strip) {
    if (!state.sections.length) {
      strip.innerHTML = "";
    } else {
      strip.innerHTML = state.sections.map((s) => {
        const count = visibleProducts.filter((p) => p.sectionId === s.id).length;
        return `
          <button type="button" class="section-chip" data-filter-section="${escapeHtml(s.id)}">
            <span>${escapeHtml(s.name)}</span>
            <span class="chip-count">${count}</span>
          </button>`;
      }).join("");
    }
  }

  // مختارات الدار
  const featured = visibleProducts.filter((p) => p.featured).slice(0, 8);
  const featBlock = $("home-featured-block");
  if (featured.length) {
    featBlock.classList.remove("hidden");
    $("home-featured-grid").innerHTML = featured.map(buildBookCardHtml).join("");
  } else {
    featBlock.classList.add("hidden");
  }

  // أحدث الإصدارات
  const latest = visibleProducts.slice(0, 12);
  $("home-latest-grid").innerHTML = latest.length
    ? latest.map(buildBookCardHtml).join("")
    : `<div class="empty-state">
         <p class="empty-state-title">المكتبة قيد التجهيز</p>
         <p class="empty-state-desc">سيتم نشر أحدث إصدارات دار صفقات كتابية قريباً.</p>
       </div>`;

  // المؤلفون
  const authBlock = $("home-authors-block");
  if (state.authors.length) {
    authBlock.classList.remove("hidden");
    $("home-authors-grid").innerHTML = state.authors.slice(0, 6).map(buildAuthorCardHtml).join("");
  } else {
    authBlock.classList.add("hidden");
  }
}

/* --- 7.2 الكتالوج والتصفية --- */
function populateCatalogFilters() {
  const secSel = $("catalog-section-filter");
  if (!secSel) return;
  const current = secSel.value;
  secSel.innerHTML = `<option value="">كل الأقسام</option>` +
    state.sections.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join("");
  secSel.value = current;
  updateCatalogSubFilter(secSel.value);
}

function updateCatalogSubFilter(sectionId) {
  const subSel = $("catalog-sub-filter");
  if (!subSel) return;
  const sec = state.sections.find((s) => s.id === sectionId);
  const subs = Array.isArray(sec?.subsections) ? sec.subsections : [];
  if (!subs.length) {
    subSel.classList.add("hidden");
    subSel.value = "";
    return;
  }
  subSel.classList.remove("hidden");
  subSel.innerHTML = `<option value="">كل التصنيفات الفرعية</option>` +
    subs.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
}

function renderCatalog() {
  const grid = $("catalog-grid");
  if (!grid) return;

  const q = String($("catalog-search")?.value || "").trim().toLowerCase();
  const secId = $("catalog-section-filter")?.value || "";
  const subName = $("catalog-sub-filter")?.value || "";
  const fmt = isDigitalEnabled() ? ($("catalog-format-filter")?.value || "") : "";
  const sort = $("catalog-sort")?.value || "latest";

  let list = getVisibleProducts().filter((p) => {
    if (secId && p.sectionId !== secId) return false;
    if (subName && p.subsection !== subName) return false;
    if (fmt === "paper" && p.paperAvailable === false) return false;
    if (fmt === "digital" && !p.digitalAvailable) return false;
    if (fmt === "free" && !p.freeRead) return false;
    if (q) {
      const tagsStr = Array.isArray(p.tags) ? p.tags.join(" ") : "";
      const hay = `${p.title || ""} ${p.authorName || ""} ${p.sectionName || ""} ${p.subsection || ""} ${p.summary || ""} ${tagsStr}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === "rating") {
    list = [...list].sort((a, b) => getProductRatingStats(b).avg - getProductRatingStats(a).avg);
  } else if (sort === "price_asc") {
    list = [...list].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
  } else if (sort === "price_desc") {
    list = [...list].sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
  }

  $("catalog-count-label").textContent = `${list.length} عمل`;
  grid.innerHTML = list.length
    ? list.map(buildBookCardHtml).join("")
    : `<div class="empty-state">
         <p class="empty-state-title">لا توجد أعمال مطابقة لبحثك</p>
         <p class="empty-state-desc">جرّب مسح كلمات البحث أو اختيار «كل الأقسام» لعرض كامل الكتالوج.</p>
       </div>`;
}

/* --- 7.3 المؤلفون --- */
function renderAuthorsView() {
  const grid = $("authors-grid");
  if (!grid) return;

  const q = String($("authors-search")?.value || "").trim().toLowerCase();
  const list = state.authors.filter((a) => {
    if (!q) return true;
    return `${a.name || ""} ${a.bio || ""}`.toLowerCase().includes(q);
  });

  grid.innerHTML = list.length
    ? list.map(buildAuthorCardHtml).join("")
    : `<div class="empty-state">
         <p class="empty-state-title">لا يوجد مؤلفون مطابقون</p>
         <p class="empty-state-desc">تحقق من الاسم أو تصفح كامل القائمة.</p>
       </div>`;
}

/* --- 7.4 المكتبة الرقمية والباقات --- */
function renderDigitalView() {
  if (!isDigitalEnabled()) return;

  const plansGrid = $("plans-grid");
  if (plansGrid) {
    plansGrid.innerHTML = state.plans.length
      ? state.plans.map((p) => {
          const features = Array.isArray(p.features) ? p.features : [];
          return `
            <article class="plan-card">
              <div>
                <div class="row-head">
                  <h3 style="margin:0;font-size:1.12rem;">${escapeHtml(p.title)}</h3>
                  ${p.badge ? `<span class="pill-tag pill-accent">${escapeHtml(p.badge)}</span>` : ""}
                </div>
                <div class="plan-price">${escapeHtml(formatPrice(p.price))}</div>
                <div class="field-hint">صلاحية لمدة ${escapeHtml(p.days || 30)} يوماً</div>
                ${features.length
                  ? `<ul class="plan-features">${features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>`
                  : ""}
              </div>
              <button type="button" class="btn btn-primary btn-block" data-select-plan="${escapeHtml(p.id)}">
                اشترك في هذه الباقة
              </button>
            </article>`;
        }).join("")
      : `<div class="empty-state">
           <p class="empty-state-title">لا توجد باقات متاحة حالياً</p>
           <p class="empty-state-desc">يمكنك استخدام كوبون هدية إن كان لديك رمز تفعيل.</p>
         </div>`;
  }

  const digGrid = $("digital-books-grid");
  if (digGrid) {
    const digitalBooks = getVisibleProducts().filter((p) => p.digitalAvailable);
    digGrid.innerHTML = digitalBooks.length
      ? digitalBooks.map(buildBookCardHtml).join("")
      : `<div class="empty-state">
           <p class="empty-state-title">الإصدارات الرقمية قادمة قريباً</p>
           <p class="empty-state-desc">تعمل الدار حالياً على تجهيز النسخ الرقمية للقراءة السحابية.</p>
         </div>`;
  }
}

/* --- 7.5 الفعاليات والأخبار --- */
function renderEventsView() {
  const grid = $("events-grid");
  if (!grid) return;

  grid.innerHTML = state.events.length
    ? state.events.map((ev) => `
        <article class="event-card">
          ${ev.imageUrl ? `<img src="${escapeHtml(ev.imageUrl)}" class="event-cover" alt="${escapeHtml(ev.title)}" loading="lazy">` : ""}
          <div class="event-body">
            <div class="row-head">
              ${ev.date ? `<span class="pill-tag pill-info">${escapeHtml(ev.date)}</span>` : ""}
              ${ev.location ? `<span class="pill-tag pill-neutral">${escapeHtml(ev.location)}</span>` : ""}
            </div>
            <h3 class="row-title" style="font-size:1.08rem;">${escapeHtml(ev.title)}</h3>
            <p class="row-sub" style="white-space:pre-wrap;">${escapeHtml(ev.content || "")}</p>
            ${ev.link
              ? `<div style="margin-top:auto;padding-top:8px;">
                   <a href="${escapeHtml(ev.link)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-sm">تفاصيل إضافية / التسجيل</a>
                 </div>`
              : ""}
          </div>
        </article>`).join("")
    : `<div class="empty-state">
         <p class="empty-state-title">لا توجد فعاليات معلنة حالياً</p>
         <p class="empty-state-desc">تابعنا لمعرفة مواعيد معارض الكتب وحفلات التوقيع القادمة.</p>
       </div>`;
}

/* --- 7.6 التذييل والصفحات الثابتة --- */
function renderFooter() {
  const pagesBox = $("footer-pages-links");
  if (pagesBox) {
    const footerPages = state.pages.filter((pg) => pg.showInFooter !== false);
    pagesBox.innerHTML = footerPages.length
      ? footerPages.map((pg) => `<button type="button" data-open-page="${escapeHtml(pg.id)}">${escapeHtml(pg.title)}</button>`).join("")
      : `<button type="button" data-goto-view="catalog">الإصدارات والكتب</button>`;
  }

  const contactBox = $("footer-contact-links");
  if (contactBox) {
    const s = state.store || {};
    const links = [];
    const wa = cleanPhone(s.whatsapp);
    if (wa) {
      links.push(`<a href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">واتساب الدار</a>`);
    }
    if (s.contactEmail) {
      links.push(`<a href="mailto:${escapeHtml(s.contactEmail)}">${escapeHtml(s.contactEmail)}</a>`);
    }
    if (s.social?.instagram) {
      links.push(`<a href="${escapeHtml(s.social.instagram)}" target="_blank" rel="noopener noreferrer">إنستغرام</a>`);
    }
    if (s.social?.x) {
      links.push(`<a href="${escapeHtml(s.social.x)}" target="_blank" rel="noopener noreferrer">منصة X</a>`);
    }
    if (s.social?.facebook) {
      links.push(`<a href="${escapeHtml(s.social.facebook)}" target="_blank" rel="noopener noreferrer">فيسبوك</a>`);
    }
    contactBox.innerHTML = links.length ? links.join("") : `<span>تواصل معنا عبر قسم الدعم الفني في حسابك.</span>`;
  }
}

function openStaticPage(slug) {
  const pg = state.pages.find((p) => p.id === slug || p.slug === slug);
  if (!pg) return showToast("الصفحة غير متوفرة", "لم يتم العثور على الصفحة المطلوبة.", "warning");
  state.activePageSlug = pg.id;
  $("static-page-title").textContent = pg.title;
  $("static-page-body").textContent = pg.content || "";
  switchView("page", false);
  window.location.hash = `page/${pg.id}`;
  updateSeoMeta({
    title: `${pg.title} | ${state.store?.storeName || "دار صفقات كتابية"}`,
    description: (pg.content || "").slice(0, 155)
  });
}

/* ==========================================================================
   8. نافذة تفاصيل الكتاب + نظام التقييمات المنضبط + نافذة المؤلف
   ========================================================================== */

function setStarPickerValue(val) {
  const n = Math.min(5, Math.max(1, Number(val) || 5));
  $("review-rating-val").value = n;
  $$("#star-picker .star-btn").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.star) <= n);
  });
}

function openBookModal(productIdOrSlug) {
  const p = getVisibleProducts().find((x) => x.id === productIdOrSlug || x.slug === productIdOrSlug);
  if (!p) return showToast("العمل غير متوفر", "قد يكون هذا العمل غير منشور حالياً.", "warning");

  state.activeBookId = p.id;
  const digitalOn = isDigitalEnabled();
  const paperAvail = p.paperAvailable !== false;
  const digitalAvail = digitalOn && Boolean(p.digitalAvailable);
  const effectivePrice = getEffectivePrice(p);
  const hasSale = paperAvail && p.salePrice && Number(p.salePrice) > 0 && Number(p.price) > Number(p.salePrice);

  $("mb-title").textContent = p.sectionName || "تفاصيل العمل";
  $("mb-heading").textContent = p.title;
  $("mb-summary").textContent = p.summary || "لا توجد نبذة مضافة بعد.";

  // الغلاف
  const coverImg = $("mb-cover");
  const coverFallback = $("mb-cover-fallback");
  if (p.coverUrl) {
    coverImg.src = p.coverUrl;
    coverImg.alt = p.title;
    coverImg.classList.remove("hidden");
    coverFallback.classList.add("hidden");
  } else {
    coverImg.classList.add("hidden");
    coverFallback.textContent = (p.title || "ص").slice(0, 1);
    coverFallback.classList.remove("hidden");
  }

  // المؤلف
  const authBtn = $("mb-author-btn");
  if (p.authorName) {
    authBtn.textContent = `تأليف: ${p.authorName}`;
    authBtn.dataset.authorId = p.authorId || "";
    authBtn.classList.remove("hidden");
  } else {
    authBtn.classList.add("hidden");
  }

  // الشارات
  const badges = [];
  if (p.sectionName) badges.push(`<span class="pill-tag pill-neutral">${escapeHtml(p.sectionName)}</span>`);
  if (p.subsection) badges.push(`<span class="pill-tag pill-neutral">${escapeHtml(p.subsection)}</span>`);
  if (digitalOn) {
    if (paperAvail && digitalAvail) badges.push(`<span class="pill-tag pill-accent">ورقي + رقمي</span>`);
    else if (digitalAvail) badges.push(`<span class="pill-tag pill-info">نسخة رقمية</span>`);
    else badges.push(`<span class="pill-tag pill-neutral">نسخة ورقية</span>`);
  }
  $("mb-badges").innerHTML = badges.join("");

  // السعر وزر السلة
  const addCartBtn = $("mb-add-cart");
  if (paperAvail) {
    $("mb-price-row").innerHTML = hasSale
      ? `<span>${escapeHtml(formatPrice(effectivePrice))}</span> <span class="book-price-old" style="font-size:.95rem;">${escapeHtml(formatPrice(p.price))}</span>`
      : `<span>${escapeHtml(formatPrice(effectivePrice))}</span>`;
    addCartBtn.classList.remove("hidden");
    addCartBtn.dataset.productId = p.id;
  } else {
    $("mb-price-row").innerHTML = `<span>${p.freeRead ? "قراءة مجانية" : "متاح ضمن الاشتراك الرقمي"}</span>`;
    addCartBtn.classList.add("hidden");
  }

  // العينة المجانية
  const previewLink = $("mb-preview-link");
  if (digitalOn && p.previewUrl) {
    previewLink.href = p.previewUrl;
    previewLink.classList.remove("hidden");
  } else {
    previewLink.classList.add("hidden");
  }

  // المواصفات الإضافية
  const specs = [];
  if (p.pages) specs.push(`<span class="spec-chip">عدد الصفحات: ${escapeHtml(p.pages)}</span>`);
  if (p.year) specs.push(`<span class="spec-chip">سنة الإصدار: ${escapeHtml(p.year)}</span>`);
  if (p.isbn) specs.push(`<span class="spec-chip" dir="ltr">ISBN: ${escapeHtml(p.isbn)}</span>`);
  if (paperAvail && p.stock !== null && p.stock !== undefined && p.stock !== "") {
    specs.push(`<span class="spec-chip">${Number(p.stock) > 0 ? "متوفر للشحن" : "نفد مؤقتاً"}</span>`);
  }
  $("mb-specs").innerHTML = specs.join("");

  const extra = $("mb-extra-details");
  if (p.details) {
    extra.textContent = p.details;
    extra.classList.remove("hidden");
  } else {
    extra.classList.add("hidden");
  }

  renderBookReviewsSection(p);
  openModal("modal-book");

  // تحديث بيانات جوجل JSON-LD للكتاب
  updateSeoMeta({
    title: p.seoTitle || `${p.title} | ${state.store?.storeName || "دار صفقات كتابية"}`,
    description: p.seoDesc || (p.summary || "").slice(0, 155),
    image: p.coverUrl || undefined,
    url: `${window.location.origin}${window.location.pathname}#book/${p.slug || p.id}`,
    schema: {
      "@context": "https://schema.org",
      "@type": "Book",
      "name": p.title,
      "description": p.summary || "",
      ...(p.authorName ? { "author": { "@type": "Person", "name": p.authorName } } : {}),
      ...(p.isbn ? { "isbn": p.isbn } : {}),
      ...(p.coverUrl ? { "image": p.coverUrl } : {}),
      ...(paperAvail ? {
        "offers": {
          "@type": "Offer",
          "price": effectivePrice,
          "priceCurrency": "SAR",
          "availability": "https://schema.org/InStock"
        }
      } : {})
    }
  });
}

function renderBookReviewsSection(product) {
  const list = getProductReviews(product.id);
  const stats = getProductRatingStats(product);

  $("mb-rating-summary").textContent = stats.count > 0
    ? `★ ${stats.avg} من 5 (${stats.count} ${stats.count === 1 ? "تقييم" : "تقييمات"})`
    : "كن أول من يقيّم هذا العمل";
  $("mb-reviews-count").textContent = `${list.length} تقييم`;

  // نموذج التقييم (يتحقق من تسجيل الدخول ومن عدم تقييد الحساب)
  const loginPrompt = $("mb-review-login-prompt");
  const restrictedBox = $("mb-review-restricted-notice");
  const reviewForm = $("form-book-review");

  if (!state.user) {
    loginPrompt.classList.remove("hidden");
    restrictedBox.classList.add("hidden");
    reviewForm.classList.add("hidden");
  } else if (state.userDoc?.banned || state.userDoc?.reviewRestricted) {
    loginPrompt.classList.add("hidden");
    restrictedBox.classList.remove("hidden");
    reviewForm.classList.add("hidden");
  } else {
    loginPrompt.classList.add("hidden");
    restrictedBox.classList.add("hidden");
    reviewForm.classList.remove("hidden");

    // إذا كان القارئ قيّم هذا الكتاب سابقاً، يظهر تقييمه للتعديل (منعاً لتكرار التقييمات)
    const myReview = state.reviews.find((r) => r.productId === product.id && r.userId === state.user.uid);
    if (myReview) {
      setStarPickerValue(myReview.rating || 5);
      $("review-comment-input").value = myReview.comment || "";
      $("btn-submit-review").textContent = "تحديث تقييمي";
    } else {
      setStarPickerValue(5);
      $("review-comment-input").value = "";
      $("btn-submit-review").textContent = "نشر التقييم";
    }
  }

  const listEl = $("mb-reviews-list");
  listEl.innerHTML = list.length
    ? list.map((r) => {
        const stars = "★".repeat(Math.min(5, Math.max(1, Number(r.rating) || 5)));
        return `
          <article class="detail-block">
            <div class="row-head" style="justify-content:space-between;">
              <strong>${escapeHtml(r.userName || "قارئ")}</strong>
              <span class="pill-tag pill-accent">${stars}</span>
            </div>
            <p style="margin:6px 0 4px;">${escapeHtml(r.comment || "")}</p>
            <div class="field-hint">${escapeHtml(formatDateAr(r.createdAt))}</div>
          </article>`;
      }).join("")
    : `<div class="field-hint" style="text-align:center;padding:12px;">لا توجد تقييمات منشورة بعد.</div>`;
}

async function handleSubmitBookReview(e) {
  e.preventDefault();
  if (!state.user) return showToast("تسجيل الدخول مطلوب", "يرجى تسجيل الدخول لإضافة تقييمك.", "warning");
  if (state.userDoc?.banned || state.userDoc?.reviewRestricted) {
    return showToast("غير مسموح", "تم تقييد صلاحية التقييم لهذا الحساب.", "error");
  }

  const product = state.products.find((p) => p.id === state.activeBookId);
  if (!product) return;

  const comment = $("review-comment-input").value.trim();
  const rating = Math.min(5, Math.max(1, Number($("review-rating-val").value) || 5));
  if (comment.length < 3) {
    return showToast("تعليق قصير جداً", "يرجى كتابة انطباع واضح ومحترم حول العمل.", "warning");
  }

  const submitBtn = $("btn-submit-review");
  setBtnLoading(submitBtn, true, "جاري النشر...");
  try {
    // معرّف فريد لكل (كتاب + قارئ) لمنع إغراق التقييمات المتكررة
    const reviewId = `${product.id}_${state.user.uid}`;
    const reviewPayload = {
      productId: product.id,
      productTitle: product.title,
      userId: state.user.uid,
      userName: state.user.displayName || state.user.email.split("@")[0],
      userEmail: normalizeEmail(state.user.email),
      rating,
      comment,
      hidden: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await setDoc(doc(db, "reviews", reviewId), reviewPayload, { merge: true });

    // تحديث الحالة المحلية فوراً
    const localReview = { id: reviewId, ...reviewPayload, createdAt: new Date() };
    const idx = state.reviews.findIndex((r) => r.id === reviewId);
    if (idx >= 0) state.reviews[idx] = localReview;
    else state.reviews.unshift(localReview);

    renderBookReviewsSection(product);
    renderHome();
    renderCatalog();
    showToast("شكراً لمشاركتك", "تم حفظ تقييمك الأدبي بنجاح.", "success");
  } catch (err) {
    showToast("تعذّر حفظ التقييم", err.message, "error");
  } finally {
    setBtnLoading(submitBtn, false);
  }
}

function openAuthorModal(authorIdOrSlug) {
  const a = state.authors.find((x) => x.id === authorIdOrSlug || x.slug === authorIdOrSlug);
  if (!a) return;
  state.activeAuthorId = a.id;

  $("ma-name").textContent = "صفحة المؤلف";
  $("ma-title").textContent = a.name;
  $("ma-bio").textContent = a.bio || "كاتب ومؤلف في دار صفقات كتابية.";

  const img = $("ma-photo");
  const fallback = $("ma-photo-fallback");
  if (a.photoUrl) {
    img.src = a.photoUrl;
    img.alt = a.name;
    img.classList.remove("hidden");
    fallback.classList.add("hidden");
  } else {
    img.classList.add("hidden");
    fallback.textContent = (a.name || "م").slice(0, 1);
    fallback.classList.remove("hidden");
  }

  const books = getVisibleProducts().filter((p) => p.authorId === a.id);
  $("ma-books-grid").innerHTML = books.length
    ? books.map(buildBookCardHtml).join("")
    : `<div class="empty-state"><p class="empty-state-title">لا توجد إصدارات منشورة حالياً لهذا المؤلف</p></div>`;

  openModal("modal-author-detail");
  updateSeoMeta({
    title: `${a.name} | مؤلفو ${state.store?.storeName || "دار صفقات كتابية"}`,
    description: (a.bio || "").slice(0, 155),
    image: a.photoUrl || undefined
  });
}

/* ==========================================================================
   9. سلة المشتريات والكوبونات وحساب الشحن
   ========================================================================== */

function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    state.cart = Array.isArray(parsed) ? parsed : [];
  } catch {
    state.cart = [];
  }
}

function saveCartToStorage() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
  } catch {
    // تجاهل إذا كان التخزين ممتلئاً
  }
}

function renderCartBadge() {
  const totalQty = state.cart.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
  const badge = $("cart-count-badge");
  if (!badge) return;
  badge.textContent = totalQty;
  badge.classList.toggle("hidden", totalQty <= 0);
}

function addToCart(productId) {
  const p = getVisibleProducts().find((x) => x.id === productId);
  if (!p) return;
  if (p.paperAvailable === false) {
    return showToast("نسخة رقمية", "هذا العمل متاح للقراءة الرقمية ولا يحتاج للشحن الورقي.", "info");
  }

  const existing = state.cart.find((it) => it.productId === p.id);
  if (existing) {
    existing.qty += 1;
  } else {
    state.cart.push({
      productId: p.id,
      title: p.title,
      price: getEffectivePrice(p),
      coverUrl: p.coverUrl || "",
      qty: 1
    });
  }
  saveCartToStorage();
  renderCartBadge();
  showToast("أُضيف إلى السلة", `تمت إضافة «${p.title}» إلى سلة مشترياتك.`, "success", 2500);
}

function calculateCartTotals() {
  const subtotal = state.cart.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 1), 0);
  let discount = 0;

  if (state.appliedCoupon) {
    const c = state.appliedCoupon;
    if (c.type === "percent") {
      discount = Math.min(subtotal, (subtotal * (Number(c.value) || 0)) / 100);
    } else if (c.type === "fixed") {
      discount = Math.min(subtotal, Number(c.value) || 0);
    }
  }

  const afterDiscount = Math.max(0, subtotal - discount);
  const baseShipping = Number(state.store?.shippingFee) || 0;
  const freeMin = Number(state.store?.freeShippingMin) || 0;
  const shipping = state.cart.length === 0
    ? 0
    : (freeMin > 0 && afterDiscount >= freeMin ? 0 : baseShipping);

  return {
    subtotal,
    discount,
    shipping,
    total: afterDiscount + shipping
  };
}

function renderCartModal() {
  const listEl = $("cart-items-list");
  const summaryBox = $("cart-summary-box");
  const couponWrap = $("cart-coupon-wrap");
  const proceedBtn = $("btn-proceed-checkout");

  if (!state.cart.length) {
    listEl.innerHTML = `
      <div class="empty-state" style="padding:30px 16px;">
        <p class="empty-state-title">سلة المشتريات فارغة</p>
        <p class="empty-state-desc">تصفّح الكتب وأضف ما يعجبك للبدء.</p>
      </div>`;
    summaryBox.classList.add("hidden");
    couponWrap.classList.add("hidden");
    $("cart-coupon-applied").classList.add("hidden");
    proceedBtn.classList.add("hidden");
    return;
  }

  listEl.innerHTML = state.cart.map((it) => `
    <div class="cart-item">
      ${it.coverUrl ? `<img src="${escapeHtml(it.coverUrl)}" class="cart-item-img" alt="">` : ""}
      <div class="cart-item-info">
        <div class="row-title" style="font-size:.93rem;">${escapeHtml(it.title)}</div>
        <div class="field-hint">${escapeHtml(formatPrice(it.price))} × ${it.qty}</div>
      </div>
      <div class="qty-control">
        <button type="button" data-cart-dec="${escapeHtml(it.productId)}" aria-label="إنقاص">−</button>
        <strong>${it.qty}</strong>
        <button type="button" data-cart-inc="${escapeHtml(it.productId)}" aria-label="زيادة">+</button>
        <button type="button" class="btn btn-danger btn-xs" data-cart-rm="${escapeHtml(it.productId)}" aria-label="حذف">✕</button>
      </div>
    </div>`).join("");

  const totals = calculateCartTotals();
  $("cart-subtotal").textContent = formatPrice(totals.subtotal);
  $("cart-shipping").textContent = totals.shipping > 0 ? formatPrice(totals.shipping) : "مجاني";
  $("cart-total").textContent = formatPrice(totals.total);

  if (totals.discount > 0 && state.appliedCoupon) {
    $("cart-discount-row").classList.remove("hidden");
    $("cart-discount").textContent = `− ${formatPrice(totals.discount)}`;
    const badge = $("cart-coupon-applied");
    badge.textContent = `كوبون مفعّل: ${state.appliedCoupon.code}`;
    badge.classList.remove("hidden");
  } else {
    $("cart-discount-row").classList.add("hidden");
    $("cart-coupon-applied").classList.add("hidden");
  }

  summaryBox.classList.remove("hidden");
  couponWrap.classList.remove("hidden");
  proceedBtn.classList.remove("hidden");
}

async function handleApplyCartCoupon() {
  const code = $("cart-coupon-input").value.trim().toUpperCase();
  if (!code) return;

  try {
    const snap = await getDoc(doc(db, "coupons", code));
    if (!snap.exists()) return showToast("كوبون غير صحيح", "تأكد من كتابة الرمز بشكل سليم.", "error");
    const c = { id: snap.id, ...snap.data() };

    if (c.active === false) return showToast("كوبون متوقف", "هذا الكوبون لم يعد فعالاً.", "warning");
    if (c.scope === "subscriptions" || c.type === "free_sub") {
      return showToast("كوبون للاشتراكات", "هذا الرمز مخصص للاشتراكات الرقمية وليس للكتب الورقية.", "info");
    }
    const used = Number(c.usedCount) || 0;
    const max = Number(c.maxUses) || 1;
    if (used >= max) return showToast("كوبون مستنفد", "تم استخدام هذا الكوبون بالحد الأقصى.", "warning");

    const exp = toDateObj(c.expiresAt);
    if (exp && exp.getTime() < Date.now()) return showToast("كوبون منتهي", "انتهت صلاحية هذا الكوبون.", "warning");

    state.appliedCoupon = c;
    renderCartModal();
    showToast("تم تطبيق الخصم", `تم تفعيل الكوبون ${c.code} بنجاح.`, "success");
  } catch (err) {
    showToast("تعذّر التحقق", err.message, "error");
  }
}

/* ==========================================================================
   10. إتمام الطلب: الموقع الجغرافي الإلزامي + واتساب / الدفع المباشر / عند الاستلام
   ========================================================================== */

function updateLocationStatusUI() {
  const url = $("chk-maps-url").value.trim();
  const pill = $("gps-status-pill");
  const preview = $("chk-map-preview-link");

  if (isValidMapsUrl(url)) {
    pill.textContent = "تم تحديد الموقع ✓";
    pill.className = "pill-tag pill-ok";
    preview.href = url;
    preview.classList.remove("hidden");
  } else {
    pill.textContent = "بانتظار تحديد الموقع";
    pill.className = "pill-tag pill-warn";
    preview.classList.add("hidden");
  }
}

function handleDetectGps() {
  if (!navigator.geolocation) {
    return showToast("المتصفح لا يدعم GPS", "يرجى نسخ رابط موقعك من تطبيق خرائط جوجل ولصقه في الخانة أدناه.", "warning");
  }
  const btn = $("btn-detect-gps");
  setBtnLoading(btn, true, "جاري التقاط موقعك...");

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude.toFixed(6);
      const lng = pos.coords.longitude.toFixed(6);
      const mapUrl = `https://www.google.com/maps?q=${lat},${lng}`;
      $("chk-lat").value = lat;
      $("chk-lng").value = lng;
      $("chk-maps-url").value = mapUrl;
      updateLocationStatusUI();
      setBtnLoading(btn, false);
      showToast("تم تحديد الموقع بنجاح", "أُرفقت إحداثيات خرائط جوجل تلقائياً لطلب الشحن.", "success");
    },
    (err) => {
      setBtnLoading(btn, false);
      const msg = err.code === 1
        ? "تم رفض إذن الموقع؛ يمكنك لصق رابط موقعك من خرائط جوجل يدوياً في الخانة أدناه."
        : "تعذّر التقاط الموقع تلقائياً؛ الصق رابط خرائط جوجل يدوياً في الخانة أدناه.";
      showToast("لم يُلتقط الموقع تلقائياً", msg, "warning", 5500);
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
  );
}

function syncCheckoutPaymentMethodUI() {
  const selected = document.querySelector('input[name="chk-payment-method"]:checked')?.value || "whatsapp";
  const waBox = $("checkout-wa-notice-box");
  const directBox = $("checkout-direct-box");
  const submitBtn = $("btn-submit-order");
  const terms = getTerms();

  waBox.classList.toggle("hidden", selected !== "whatsapp");
  directBox.classList.toggle("hidden", selected !== "direct");

  if (selected === "whatsapp") {
    submitBtn.textContent = terms.btnWhatsappOrder || "تأكيد الطلب والمتابعة عبر واتساب";
  } else if (selected === "direct") {
    submitBtn.textContent = "تأكيد الطلب وإرسال الفاتورة";
  } else {
    submitBtn.textContent = "تأكيد الطلب (الدفع عند الاستلام)";
  }
}

function openCheckoutModal() {
  if (!state.cart.length) return;
  const f = getFeatures();
  const s = state.store || {};
  const totals = calculateCartTotals();

  $("chk-final-total").textContent = formatPrice(totals.total);

  // تعبئة بيانات المسجل تلقائياً
  if (state.user) {
    $("checkout-guest-tip").classList.add("hidden");
    if (!$("chk-name").value) $("chk-name").value = state.user.displayName || "";
    if (!$("chk-email").value) $("chk-email").value = state.user.email || "";
  } else {
    $("checkout-guest-tip").classList.remove("hidden");
  }

  // إظهار طرق الدفع المفعّلة فقط من استوديو المطور
  const cardWa = $("method-card-whatsapp");
  const cardDirect = $("method-card-direct");
  const cardCod = $("method-card-cod");

  cardWa.classList.toggle("hidden", !f.whatsappCheckout);
  cardDirect.classList.toggle("hidden", !f.directPayment);
  cardCod.classList.toggle("hidden", !f.cod);

  if (s.gatewayLabel) {
    $("method-direct-title").textContent = `الدفع المباشر (${s.gatewayLabel})`;
  } else {
    $("method-direct-title").textContent = "الدفع المباشر / التحويل البنكي";
  }

  $("checkout-payment-instructions").textContent =
    s.paymentInstructions || "سيتم التواصل معك لإتمام الدفع المباشر بعد تأكيد الفاتورة.";

  // اختيار أول طريقة مفعلة تلقائياً
  const orderOfChoice = [
    { enabled: f.whatsappCheckout, val: "whatsapp" },
    { enabled: f.directPayment, val: "direct" },
    { enabled: f.cod, val: "cod" }
  ];
  const firstEnabled = orderOfChoice.find((x) => x.enabled)?.val || "whatsapp";
  const radio = document.querySelector(`input[name="chk-payment-method"][value="${firstEnabled}"]`);
  if (radio) radio.checked = true;

  updateLocationStatusUI();
  syncCheckoutPaymentMethodUI();
  openModal("modal-checkout");
}

async function uploadReceiptToBridge(file) {
  if (!state.user) {
    throw new Error("يرجى تسجيل الدخول بحساب Google أولاً لرفع صورة الإيصال، أو إرساله عبر واتساب.");
  }
  const token = await state.user.getIdToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", "receipts");

  const res = await fetch(`${state.bridgeUrl}/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || "فشل رفع صورة الإيصال");
  return data;
}

function buildWhatsappOrderMessage(order) {
  const storeName = state.store?.storeName || "دار صفقات كتابية";
  const itemsText = (order.items || [])
    .map((it, i) => `${i + 1}. ${it.title} × ${it.qty} — ${formatPrice(it.price * it.qty)}`)
    .join("\n");

  return [
    `السلام عليكم *${storeName}*، أرغب بتأكيد طلبي من الموقع:`,
    `• رقم الفاتورة: *#${order.invoiceNo}*`,
    `• الاسم: ${order.userName}`,
    `• الجوال: ${order.phone}`,
    order.userEmail ? `• البريد: ${order.userEmail}` : "",
    `• العنوان: ${order.address}`,
    `• الموقع على خرائط جوجل:\n${order.locationUrl}`,
    `------------------`,
    `*الكتب المطلوبة:*\n${itemsText}`,
    order.couponCode ? `• كود الخصم: ${order.couponCode} (−${formatPrice(order.discount)})` : "",
    `• الشحن: ${order.shippingFee > 0 ? formatPrice(order.shippingFee) : "مجاني"}`,
    `• *الإجمالي النهائي: ${formatPrice(order.total)}*`
  ].filter(Boolean).join("\n");
}

async function handleCheckoutSubmit(e) {
  e.preventDefault();
  if (!state.cart.length) return;

  const name = $("chk-name").value.trim();
  const phone = $("chk-phone").value.trim();
  const email = normalizeEmail($("chk-email").value || state.user?.email || "");
  const city = $("chk-city").value.trim();
  const addressDetail = $("chk-address").value.trim();
  const mapsUrl = $("chk-maps-url").value.trim();
  const lat = $("chk-lat").value.trim();
  const lng = $("chk-lng").value.trim();
  const paymentMethod = document.querySelector('input[name="chk-payment-method"]:checked')?.value || "whatsapp";

  if (!isValidMapsUrl(mapsUrl)) {
    $("chk-maps-url").focus();
    return showToast(
      "الموقع الجغرافي إلزامي",
      "يرجى الضغط على «تحديد موقعي الحالي (GPS)» أو لصق رابط موقع التوصيل من خرائط جوجل (Google Maps).",
      "warning",
      5500
    );
  }

  const submitBtn = $("btn-submit-order");
  setBtnLoading(submitBtn, true, "جاري تسجيل الفاتورة...");

  try {
    const totals = calculateCartTotals();
    const invoiceNo = `SQ-${Date.now().toString().slice(-6)}`;
    const fullAddress = `${city} — ${addressDetail}`;

    const orderPayload = {
      invoiceNo,
      type: "store",
      status: "pending",
      paymentMethod,
      userId: state.user?.uid || "",
      userName: name,
      userEmail: email,
      phone,
      city,
      address: fullAddress,
      locationUrl: mapsUrl,
      mapsUrl,
      location: {
        lat: lat ? Number(lat) : null,
        lng: lng ? Number(lng) : null,
        mapsUrl
      },
      items: state.cart.map((it) => ({
        productId: it.productId,
        title: it.title,
        price: Number(it.price) || 0,
        qty: Number(it.qty) || 1
      })),
      subtotal: totals.subtotal,
      discount: totals.discount,
      shippingFee: totals.shipping,
      total: totals.total,
      couponCode: state.appliedCoupon?.code || "",
      receiptUrl: paymentMethod === "direct" ? $("chk-receipt-url").value.trim() : "",
      receiptKey: paymentMethod === "direct" ? $("chk-receipt-key").value.trim() : "",
      storeContactEmail: state.store?.contactEmail || "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await addDoc(collection(db, "orders"), orderPayload);

    // تحديث عداد استخدام الكوبون إن وُجد
    if (state.appliedCoupon?.id) {
      await updateDoc(doc(db, "coupons", state.appliedCoupon.id), {
        usedCount: increment(1),
        ...(email ? { usedBy: arrayUnion(email) } : {})
      }).catch(() => {});
    }

    // تفريغ السلة
    state.cart = [];
    state.appliedCoupon = null;
    saveCartToStorage();
    renderCartBadge();
    $("form-checkout").reset();
    $("chk-receipt-url").value = "";
    $("chk-receipt-key").value = "";
    $("chk-receipt-status").textContent = "لم يتم إرفاق إيصال";

    if (state.user) {
      await loadUserAccountData();
    }

    // عرض نافذة نجاح الفاتورة والتحويل لواتساب
    $("mos-invoice-no").textContent = `فاتورة #${invoiceNo}`;
    const waNumber = cleanPhone(state.store?.whatsapp);
    const waBox = $("mos-wa-box");

    if (paymentMethod === "whatsapp" && waNumber) {
      const waMsg = buildWhatsappOrderMessage(orderPayload);
      const waHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(waMsg)}`;
      $("mos-wa-link").href = waHref;
      $("mos-wa-note").textContent = getTerms().whatsappNotice;
      $("mos-desc").textContent = "تم حفظ فاتورتك بنجاح في نظام الدار، ويمكنك متابعة حالتها في أي وقت من قسم «طلباتي وحسابي».";
      waBox.classList.remove("hidden");
    } else {
      $("mos-desc").textContent = "تم تسجيل فاتورتك وإرسالها لإدارة الدار بنجاح. يمكنك متابعة حالة الشحن من قسم «طلباتي وحسابي».";
      waBox.classList.add("hidden");
    }

    openModal("modal-order-success");
  } catch (err) {
    showToast("تعذّر إرسال الطلب", err.message, "error");
  } finally {
    setBtnLoading(submitBtn, false);
  }
}

/* ==========================================================================
   11. الاشتراكات الرقمية وكوبونات الهدية (تعمل عند تفعيل المكتبة الرقمية)
   ========================================================================== */

function openSubscribeModal(planId) {
  if (!state.user) {
    showToast("تسجيل الدخول مطلوب", "يرجى تسجيل الدخول بحساب Google أولاً لربط الاشتراك بحسابك.", "warning");
    triggerGoogleLogin();
    return;
  }

  const plan = state.plans.find((p) => p.id === planId);
  if (!plan) return;

  $("msub-plan-id").value = plan.id;
  $("msub-plan-summary").innerHTML = `
    <strong>${escapeHtml(plan.title)}</strong><br>
    السعر: <strong>${escapeHtml(formatPrice(plan.price))}</strong> · المدة: <strong>${escapeHtml(plan.days || 30)} يوماً</strong>
  `;

  const f = getFeatures();
  const dirBox = $("msub-direct-instructions");
  if (f.directPayment && state.store?.paymentInstructions) {
    $("msub-instructions-text").textContent = state.store.paymentInstructions;
    dirBox.classList.remove("hidden");
  } else {
    dirBox.classList.add("hidden");
  }

  openModal("modal-subscribe");
}

async function handleSubscribeSubmit(e) {
  e.preventDefault();
  if (!state.user) return;
  const plan = state.plans.find((p) => p.id === $("msub-plan-id").value);
  if (!plan) return;

  const btn = e.target.querySelector('button[type="submit"]');
  setBtnLoading(btn, true, "جاري تسجيل الطلب...");

  try {
    const invoiceNo = `SUB-${Date.now().toString().slice(-6)}`;
    const phone = $("msub-phone").value.trim();
    const orderPayload = {
      invoiceNo,
      type: "subscription",
      status: "pending",
      paymentMethod: getFeatures().directPayment ? "direct" : "whatsapp",
      userId: state.user.uid,
      userName: state.user.displayName || state.user.email.split("@")[0],
      userEmail: normalizeEmail(state.user.email),
      phone,
      planId: plan.id,
      planTitle: plan.title,
      planDays: Number(plan.days) || 30,
      total: Number(plan.price) || 0,
      receiptUrl: $("msub-receipt-url").value.trim(),
      receiptKey: $("msub-receipt-key").value.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await addDoc(collection(db, "orders"), orderPayload);
    await loadUserAccountData();

    $("mos-invoice-no").textContent = `طلب اشتراك #${invoiceNo}`;
    const waNumber = cleanPhone(state.store?.whatsapp);
    if (waNumber) {
      const msg = `مرحباً ${state.store?.storeName || "دار صفقات كتابية"}، أرغب بتأكيد اشتراكي في (${plan.title}) رقم الطلب #${invoiceNo} على البريد: ${state.user.email}`;
      $("mos-wa-link").href = `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
      $("mos-wa-box").classList.remove("hidden");
    } else {
      $("mos-wa-box").classList.add("hidden");
    }
    $("mos-desc").textContent = "تم استلام طلب الاشتراك، وسيتم تفعيله على حسابك فور المراجعة.";
    openModal("modal-order-success");
  } catch (err) {
    showToast("خطأ", err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

async function handleRedeemGiftCoupon(e) {
  e.preventDefault();
  if (!state.user) {
    showToast("تسجيل الدخول مطلوب", "سجّل دخولك أولاً لتفعيل كوبون الهدية على بريدك.", "warning");
    return triggerGoogleLogin();
  }

  const code = $("gift-coupon-input").value.trim().toUpperCase();
  if (!code) return;
  const btn = e.target.querySelector('button[type="submit"]');
  setBtnLoading(btn, true, "جاري التحقق...");

  try {
    const snap = await getDoc(doc(db, "coupons", code));
    if (!snap.exists()) throw new Error("رمز الكوبون غير صحيح.");
    const c = snap.data();

    if (c.active === false) throw new Error("هذا الكوبون متوقف حالياً.");
    if (c.type !== "free_sub") throw new Error("هذا الكوبون مخصص للخصم في السلة وليس هدية اشتراك مجاني.");
    const used = Number(c.usedCount) || 0;
    const max = Number(c.maxUses) || 1;
    if (used >= max) throw new Error("تم استخدام هذا الكوبون مسبقاً.");

    const exp = toDateObj(c.expiresAt);
    if (exp && exp.getTime() < Date.now()) throw new Error("انتهت صلاحية هذا الكوبون.");

    const email = normalizeEmail(state.user.email);
    const days = Math.max(1, Number(c.subDays) || 30);
    const existingExp = state.userSub && isSubActive(state.userSub) && !state.userSub.lifetime
      ? toDateObj(state.userSub.expiresAt)
      : null;
    const baseMs = existingExp && existingExp.getTime() > Date.now() ? existingExp.getTime() : Date.now();

    await setDoc(doc(db, "subscriptions", email), {
      email,
      active: true,
      lifetime: false,
      expiresAt: Timestamp.fromDate(new Date(baseMs + days * 86400000)),
      note: `تفعيل فوري بكوبون الهدية: ${code}`,
      updatedAt: serverTimestamp()
    }, { merge: true });

    await updateDoc(doc(db, "coupons", code), {
      usedCount: increment(1),
      usedBy: arrayUnion(email)
    }).catch(() => {});

    $("gift-coupon-input").value = "";
    await loadUserAccountData();
    showToast("مبارك لك!", `تم تفعيل اشتراكك الرقمي لمدة ${days} يوماً بنجاح.`, "success", 5000);
  } catch (err) {
    showToast("تعذّر تفعيل الكوبون", err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

/* ==========================================================================
   12. حساب القارئ: فواتيري وطلباتي + كتبي (للمؤلف) + الدعم الفني
   ========================================================================== */

const ORDER_STATUS_META = {
  pending: { label: "بانتظار المراجعة", cls: "pill-warn" },
  processing: { label: "قيد التجهيز / الشحن", cls: "pill-info" },
  completed: { label: "مكتمل / معتمد", cls: "pill-ok" },
  rejected: { label: "مرفوض / ملغي", cls: "pill-danger" }
};

async function loadUserAccountData() {
  if (!state.user) return;
  const uid = state.user.uid;
  const email = normalizeEmail(state.user.email);

  try {
    // 1. ملف المستخدم
    const userRef = doc(db, "users", uid);
    const userSnap = await getDoc(userRef).catch(() => null);
    if (!userSnap || !userSnap.exists()) {
      await setDoc(userRef, {
        name: state.user.displayName || email.split("@")[0],
        email,
        photoURL: state.user.photoURL || "",
        banned: false,
        reviewRestricted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true }).catch(() => {});
      state.userDoc = { id: uid, email, banned: false, reviewRestricted: false };
    } else {
      state.userDoc = { id: userSnap.id, ...userSnap.data() };
    }

    // 2. الاشتراك الرقمي
    const subSnap = await getDoc(doc(db, "subscriptions", email)).catch(() => null);
    state.userSub = subSnap && subSnap.exists() ? { id: subSnap.id, ...subSnap.data() } : null;

    // 3. طلبات القارئ (بالـ UID أو بالبريد)
    const [ordersByUid, ordersByEmail, ticketsSnap] = await Promise.all([
      getDocs(query(collection(db, "orders"), where("userId", "==", uid))).catch(() => null),
      getDocs(query(collection(db, "orders"), where("userEmail", "==", email))).catch(() => null),
      getDocs(query(collection(db, "tickets"), where("userId", "==", uid))).catch(() => null)
    ]);

    const orderMap = new Map();
    ordersByUid?.docs.forEach((d) => orderMap.set(d.id, { id: d.id, ...d.data() }));
    ordersByEmail?.docs.forEach((d) => orderMap.set(d.id, { id: d.id, ...d.data() }));

    state.userOrders = Array.from(orderMap.values()).sort(
      (a, b) => (toDateObj(b.createdAt)?.getTime() || 0) - (toDateObj(a.createdAt)?.getTime() || 0)
    );

    state.userTickets = (ticketsSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(
      (a, b) => (toDateObj(b.createdAt)?.getTime() || 0) - (toDateObj(a.createdAt)?.getTime() || 0)
    );
  } catch (err) {
    console.warn("خطأ في جلب بيانات الحساب:", err.message);
  }

  renderAccountView();
}

function renderAccountView() {
  const guestPanel = $("account-guest-panel");
  const memberPanel = $("account-member-panel");
  const headerAvatar = $("header-user-avatar");
  const headerIcon = $("header-user-icon");
  const headerLabel = $("header-user-label");

  if (!state.user) {
    guestPanel?.classList.remove("hidden");
    memberPanel?.classList.add("hidden");
    headerAvatar?.classList.add("hidden");
    headerIcon?.classList.remove("hidden");
    if (headerLabel) headerLabel.textContent = "دخول";
    return;
  }

  guestPanel?.classList.add("hidden");
  memberPanel?.classList.remove("hidden");

  const displayName = state.user.displayName || state.user.email.split("@")[0];
  const email = normalizeEmail(state.user.email);

  if (headerLabel) headerLabel.textContent = displayName.split(" ")[0];
  if (state.user.photoURL) {
    headerAvatar.src = state.user.photoURL;
    headerAvatar.classList.remove("hidden");
    headerIcon.classList.add("hidden");
    $("acc-avatar").src = state.user.photoURL;
    $("acc-avatar").classList.remove("hidden");
  } else {
    headerAvatar.classList.add("hidden");
    headerIcon.classList.remove("hidden");
    $("acc-avatar").classList.add("hidden");
  }

  $("acc-name").textContent = displayName;
  $("acc-email").textContent = email;

  const badges = [];
  if (isDigitalEnabled() && isSubActive(state.userSub)) {
    badges.push(`<span class="pill-tag pill-ok">مشترك رقمي نشط</span>`);
  }
  const linkedAuthor = state.authors.find((a) => normalizeEmail(a.email) === email);
  if (linkedAuthor) {
    badges.push(`<span class="pill-tag pill-accent">مؤلف معتمد بالدار</span>`);
  }
  $("acc-badges").innerHTML = badges.join("");

  // تبويب كتبي للمؤلف
  const authorTabBtn = $("tab-btn-author-books");
  if (linkedAuthor) {
    authorTabBtn.classList.remove("hidden");
    const myBooks = getVisibleProducts().filter((p) => p.authorId === linkedAuthor.id || normalizeEmail(p.authorEmail) === email);
    $("acc-author-books-grid").innerHTML = myBooks.length
      ? myBooks.map(buildBookCardHtml).join("")
      : `<div class="empty-state"><p class="empty-state-title">لا توجد أعمال مرتبطة حالياً</p></div>`;
  } else {
    authorTabBtn.classList.add("hidden");
  }

  // 1. قائمة الفواتير والطلبات
  const ordersEl = $("acc-orders-list");
  ordersEl.innerHTML = state.userOrders.length
    ? state.userOrders.map((o) => {
        const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.pending;
        const itemsSummary = Array.isArray(o.items) && o.items.length
          ? o.items.map((it) => `${it.title} × ${it.qty || 1}`).join(" · ")
          : (o.planTitle ? `باقة: ${o.planTitle}` : "طلب متجر");

        const waNumber = cleanPhone(state.store?.whatsapp);
        const canReopenWa = o.paymentMethod === "whatsapp" && o.status === "pending" && waNumber;
        const waHref = canReopenWa
          ? `https://wa.me/${waNumber}?text=${encodeURIComponent(buildWhatsappOrderMessage(o))}`
          : "";

        return `
          <article class="row-card">
            <div class="row-main">
              <div class="row-head">
                <h4 class="row-title">فاتورة #${escapeHtml(o.invoiceNo || o.id.slice(0, 8))}</h4>
                <span class="pill-tag ${st.cls}">${st.label}</span>
                <span class="pill-tag pill-neutral">${escapeHtml(formatPrice(o.total))}</span>
              </div>
              <p class="row-sub">${escapeHtml(itemsSummary)}</p>
              ${o.adminNote ? `<p class="row-sub" style="color:var(--brand);font-weight:600;">ملاحظة الدار: ${escapeHtml(o.adminNote)}</p>` : ""}
              <div class="row-meta">${escapeHtml(formatDateAr(o.createdAt, true))}</div>
            </div>
            <div class="row-actions">
              ${canReopenWa ? `<a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-xs">متابعة عبر واتساب</a>` : ""}
            </div>
          </article>`;
      }).join("")
    : `<div class="empty-state">
         <p class="empty-state-title">لا توجد فواتير أو طلبات مسجلة بعد</p>
         <p class="empty-state-desc">جميع طلباتك من المتجر ستُحفظ هنا تلقائياً لتتابع حالتها خطوة بخطوة.</p>
       </div>`;

  // 2. بطاقة الاشتراك الرقمي
  if (isDigitalEnabled()) {
    const subCard = $("acc-sub-card");
    if (isSubActive(state.userSub)) {
      subCard.innerHTML = `
        <div class="row-head">
          <h3 style="margin:0;color:var(--brand);">اشتراكك الرقمي نشط ✓</h3>
          <span class="pill-tag pill-ok">${state.userSub.lifetime ? "مدى الحياة" : `صالح حتى ${formatDateAr(state.userSub.expiresAt)}`}</span>
        </div>
        <p class="block-sub">يمكنك الآن تسجيل الدخول بنفس هذا البريد داخل تطبيق القراءة للاستمتاع بمكتبة الدار.</p>
      `;
    } else {
      subCard.innerHTML = `
        <h3 style="margin:0;color:var(--brand);">لا يوجد اشتراك رقمي نشط حالياً</h3>
        <p class="block-sub">استعرض باقات المكتبة الرقمية أو فعّل كوبون هدية للبدء.</p>
        <div class="inline-actions">
          <button type="button" class="btn btn-primary btn-sm" data-goto-view="digital">استعراض الباقات</button>
        </div>
      `;
    }
  }

  // 3. تذاكر الدعم الفني
  const ticketsEl = $("acc-tickets-list");
  ticketsEl.innerHTML = state.userTickets.length
    ? state.userTickets.map((t) => `
        <article class="row-card">
          <div class="row-main">
            <div class="row-head">
              <h4 class="row-title">${escapeHtml(t.subject)}</h4>
              <span class="pill-tag ${t.status === "replied" ? "pill-ok" : t.status === "closed" ? "pill-neutral" : "pill-warn"}">
                ${t.status === "replied" ? "تم الرد" : t.status === "closed" ? "مغلقة" : "قيد المراجعة"}
              </span>
            </div>
            <p class="row-sub">${escapeHtml(t.message)}</p>
            ${t.reply ? `<div class="detail-block" style="margin-top:8px;"><strong>رد إدارة الدار:</strong><br>${escapeHtml(t.reply)}</div>` : ""}
            <div class="row-meta">${escapeHtml(formatDateAr(t.createdAt, true))}</div>
          </div>
        </article>`).join("")
    : `<div class="field-hint" style="text-align:center;padding:10px;">لم تقم بفتح أي تذاكر دعم فني حتى الآن.</div>`;
}

async function handleNewTicketSubmit(e) {
  e.preventDefault();
  if (!state.user) return;
  const subject = $("ticket-subject").value.trim();
  const message = $("ticket-message").value.trim();
  if (!subject || !message) return;

  const btn = e.target.querySelector('button[type="submit"]');
  setBtnLoading(btn, true, "جاري الإرسال...");
  try {
    await addDoc(collection(db, "tickets"), {
      userId: state.user.uid,
      userName: state.user.displayName || state.user.email.split("@")[0],
      userEmail: normalizeEmail(state.user.email),
      subject,
      message,
      status: "open",
      reply: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    e.target.reset();
    showToast("تم إرسال التذكرة", "وصلت رسالتك لفريق الدعم الفني وسيتم الرد عليك هنا قريباً.", "success");
    await loadUserAccountData();
  } catch (err) {
    showToast("تعذّر الإرسال", err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

/* ==========================================================================
   13. التنقل، الروابط المباشرة (Deep Linking)، والمصادقة
   ========================================================================== */

function switchView(viewName, updateHash = true) {
  if (viewName === "digital" && !isDigitalEnabled()) viewName = "home";
  state.activeView = viewName;

  $$(".nav-pill").forEach((b) => b.classList.toggle("active", b.dataset.view === viewName));
  $$(".view-section").forEach((sec) => sec.classList.toggle("active", sec.id === `view-${viewName}`));

  if (updateHash && viewName !== "page") {
    history.replaceState(null, "", `#${viewName}`);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function handleInitialRoute() {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#\/?/, "");

  const qBook = params.get("book");
  const qAuthor = params.get("author");
  const qPage = params.get("page");

  if (qBook) return openBookModal(qBook);
  if (qAuthor) return openAuthorModal(qAuthor);
  if (qPage) return openStaticPage(qPage);

  if (hash.startsWith("book/")) {
    return openBookModal(decodeURIComponent(hash.slice(5)));
  }
  if (hash.startsWith("author/")) {
    return openAuthorModal(decodeURIComponent(hash.slice(7)));
  }
  if (hash.startsWith("page/")) {
    return openStaticPage(decodeURIComponent(hash.slice(5)));
  }
  if (["home", "catalog", "authors", "digital", "events", "account"].includes(hash)) {
    switchView(hash, false);
  }
}

async function triggerGoogleLogin() {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    if (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, googleProvider);
    } else if (err.code !== "auth/popup-closed-by-user") {
      showToast("تعذّر تسجيل الدخول", err.message, "error");
    }
  }
}

/* ==========================================================================
   14. ربط جميع الأحداث وتفويض النقرات
   ========================================================================== */

function bindEvents() {
  // التنقل الرئيسي
  $$(".nav-pill").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  // البحث السريع في الشريط العلوي
  $("btn-open-search")?.addEventListener("click", () => {
    const bar = $("quick-search-bar");
    bar.classList.toggle("hidden");
    if (!bar.classList.contains("hidden")) $("global-search-input").focus();
  });
  $("btn-close-search")?.addEventListener("click", () => $("quick-search-bar").classList.add("hidden"));
  $("global-search-input")?.addEventListener("input", (e) => {
    $("catalog-search").value = e.target.value;
    if (state.activeView !== "catalog") switchView("catalog");
    renderCatalog();
  });

  // السلة والحساب
  $("btn-open-cart")?.addEventListener("click", () => {
    renderCartModal();
    openModal("modal-cart");
  });
  $("btn-account-trigger")?.addEventListener("click", () => switchView("account"));
  $("btn-account-google-login")?.addEventListener("click", triggerGoogleLogin);
  $("btn-checkout-google-login")?.addEventListener("click", triggerGoogleLogin);
  $("btn-review-login")?.addEventListener("click", triggerGoogleLogin);
  $("btn-user-logout")?.addEventListener("click", async () => {
    await signOut(auth);
    showToast("تم تسجيل الخروج", "نراك قريباً في دار صفقات كتابية.", "info");
  });

  // تبويبات الحساب الفرعية
  $$("[data-acc-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.accTab;
      $$("[data-acc-tab]").forEach((b) => b.classList.toggle("active", b.dataset.accTab === tab));
      $$("#account-member-panel .subview").forEach((v) => v.classList.toggle("active", v.id === `acc-panel-${tab}`));
    });
  });

  // فلاتر الكتالوج والمؤلفين
  $("catalog-search")?.addEventListener("input", renderCatalog);
  $("catalog-section-filter")?.addEventListener("change", (e) => {
    updateCatalogSubFilter(e.target.value);
    renderCatalog();
  });
  $("catalog-sub-filter")?.addEventListener("change", renderCatalog);
  $("catalog-format-filter")?.addEventListener("change", renderCatalog);
  $("catalog-sort")?.addEventListener("change", renderCatalog);
  $("authors-search")?.addEventListener("input", renderAuthorsView);

  // نافذة الكتاب والتقييمات
  $("mb-add-cart")?.addEventListener("click", (e) => {
    const id = e.currentTarget.dataset.productId;
    if (id) addToCart(id);
  });
  $("mb-author-btn")?.addEventListener("click", (e) => {
    const authId = e.currentTarget.dataset.authorId;
    if (authId) openAuthorModal(authId);
  });
  $("mb-share-btn")?.addEventListener("click", async () => {
    const p = state.products.find((x) => x.id === state.activeBookId);
    if (!p) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#book/${p.slug || p.id}`;
    if (navigator.share) {
      navigator.share({ title: p.title, text: p.summary || p.title, url: shareUrl }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
      showToast("تم نسخ الرابط", "يمكنك مشاركة رابط الكتاب الآن.", "success", 2400);
    }
  });

  $$("#star-picker .star-btn").forEach((btn) => {
    btn.addEventListener("click", () => setStarPickerValue(btn.dataset.star));
  });
  $("form-book-review")?.addEventListener("submit", handleSubmitBookReview);

  // السلة وإتمام الطلب والموقع الجغرافي
  $("btn-apply-cart-coupon")?.addEventListener("click", handleApplyCartCoupon);
  $("btn-proceed-checkout")?.addEventListener("click", openCheckoutModal);
  $("btn-back-to-cart")?.addEventListener("click", () => {
    renderCartModal();
    openModal("modal-cart");
  });
  $("btn-detect-gps")?.addEventListener("click", handleDetectGps);
  $("chk-maps-url")?.addEventListener("input", updateLocationStatusUI);

  $$('input[name="chk-payment-method"]').forEach((r) => {
    r.addEventListener("change", syncCheckoutPaymentMethodUI);
  });

  $("chk-receipt-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    $("chk-receipt-status").textContent = "جاري رفع الإيصال...";
    try {
      const res = await uploadReceiptToBridge(file);
      $("chk-receipt-url").value = res.url;
      $("chk-receipt-key").value = res.key;
      $("chk-receipt-status").textContent = `تم إرفاق الإيصال: ${file.name}`;
      showToast("تم رفع الإيصال", "صورة الإيصال جاهزة مع الفاتورة.", "success");
    } catch (err) {
      $("chk-receipt-status").textContent = "تعذّر الرفع";
      showToast("تنبيه", err.message, "warning", 5000);
    } finally {
      e.target.value = "";
    }
  });

  $("msub-receipt-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    $("msub-receipt-status").textContent = "جاري رفع الإيصال...";
    try {
      const res = await uploadReceiptToBridge(file);
      $("msub-receipt-url").value = res.url;
      $("msub-receipt-key").value = res.key;
      $("msub-receipt-status").textContent = `تم إرفاق: ${file.name}`;
    } catch (err) {
      $("msub-receipt-status").textContent = "تعذّر الرفع";
      showToast("تنبيه", err.message, "warning");
    } finally {
      e.target.value = "";
    }
  });

  $("form-checkout")?.addEventListener("submit", handleCheckoutSubmit);
  $("form-subscribe")?.addEventListener("submit", handleSubscribeSubmit);
  $("form-redeem-gift")?.addEventListener("submit", handleRedeemGiftCoupon);
  $("form-new-ticket")?.addEventListener("submit", handleNewTicketSubmit);

  $("btn-mos-orders")?.addEventListener("click", () => {
    closeAllModals();
    switchView("account");
  });

  // إغلاق النوافذ المنبثقة
  $$(".modal-close").forEach((btn) => btn.addEventListener("click", closeAllModals));
  $("modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target === $("modal-backdrop")) closeAllModals();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllModals();
  });

  // تفويض النقرات للعناصر الديناميكية
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-open-book],[data-add-cart],[data-open-author],[data-filter-section],[data-goto-view],[data-nav],[data-open-page],[data-select-plan],[data-cart-inc],[data-cart-dec],[data-cart-rm]");
    if (!el) return;

    if (el.dataset.addCart) {
      e.stopPropagation();
      return addToCart(el.dataset.addCart);
    }
    if (el.dataset.openBook) return openBookModal(el.dataset.openBook);
    if (el.dataset.openAuthor) return openAuthorModal(el.dataset.openAuthor);

    if (el.dataset.filterSection) {
      $("catalog-section-filter").value = el.dataset.filterSection;
      updateCatalogSubFilter(el.dataset.filterSection);
      switchView("catalog");
      renderCatalog();
      return;
    }

    if (el.dataset.gotoView) return switchView(el.dataset.gotoView);
    if (el.dataset.nav) {
      e.preventDefault();
      return switchView(el.dataset.nav);
    }
    if (el.dataset.openPage) return openStaticPage(el.dataset.openPage);
    if (el.dataset.selectPlan) return openSubscribeModal(el.dataset.selectPlan);

    // تعديل كميات السلة
    if (el.dataset.cartInc) {
      const it = state.cart.find((x) => x.productId === el.dataset.cartInc);
      if (it) {
        it.qty += 1;
        saveCartToStorage();
        renderCartBadge();
        renderCartModal();
      }
      return;
    }
    if (el.dataset.cartDec) {
      const idx = state.cart.findIndex((x) => x.productId === el.dataset.cartDec);
      if (idx >= 0) {
        if (state.cart[idx].qty > 1) state.cart[idx].qty -= 1;
        else state.cart.splice(idx, 1);
        saveCartToStorage();
        renderCartBadge();
        renderCartModal();
      }
      return;
    }
    if (el.dataset.cartRm) {
      state.cart = state.cart.filter((x) => x.productId !== el.dataset.cartRm);
      saveCartToStorage();
      renderCartBadge();
      renderCartModal();
    }
  });
}

/* ==========================================================================
   15. دورة حياة المصادقة وتشغيل المتجر
   ========================================================================== */

function initAuth() {
  getRedirectResult(auth).catch(() => {});
  onAuthStateChanged(auth, async (user) => {
    state.user = user || null;
    if (user) {
      await loadUserAccountData();
    } else {
      state.userDoc = null;
      state.userSub = null;
      state.userOrders = [];
      state.userTickets = [];
      renderAccountView();
    }

    // تحديث نموذج التقييم إن كانت نافذة كتاب مفتوحة
    if (state.activeBookId) {
      const p = state.products.find((x) => x.id === state.activeBookId);
      if (p) renderBookReviewsSection(p);
    }
  });
}

/* الانطلاق */
loadCartFromStorage();
bindEvents();
initAuth();
loadPublicStoreData();
