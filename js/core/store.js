import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  arrayUnion,
  arrayRemove,
  increment,
  serverTimestamp,
  onSnapshot
} from "./firebase-client.js";
import { safeUrl } from "./safe.js";
import {
  sanitizePublicBook,
  normalizePublicAuthor,
  authorForPublicCache,
  isStrictlyVerifiedAuthor
} from "./public-book.js";
import { applyCurrencyConfig, couponCurrencyError } from "./currency.js";
import { normalizeFeatures, isFeatureOn } from "./features.js";
import { getAutoCouponsViaBridge, getMyAuthorViaBridge } from "./bridge-client.js";
import {
  sanitizeCart,
  sanitizeCartItem,
  resolveStockCap,
  clampQty
} from "./cart-logic.js";

const BOOT_CACHE_KEY = "safaqat_store_boot_cache_v2";
const LOCAL_CART_KEY = "safaqat_guest_cart_v2";
const LOCAL_INTERESTS_KEY = "safaqat_interests_v2";
const VIEW_MODE_KEY = "safaqat_books_view_mode_v2";
const BOOKS_PAGE_SIZE = 16;

/* أقفال العمليات الجارية لمنع التكرار وتضاعف العدادات في طبقة البيانات */
const pendingOps = new Set();
const inflightLoaders = new Map();
let sessionSyncSeq = 0;

function runOncePerKey(key, fn) {
  if (inflightLoaders.has(key)) return inflightLoaders.get(key);
  const p = Promise.resolve()
    .then(fn)
    .finally(() => {
      inflightLoaders.delete(key);
    });
  inflightLoaders.set(key, p);
  return p;
}

export function isOpPending(key) {
  return pendingOps.has(key);
}

export const DEFAULT_LABELS = {
  appName: "SAAD",
  siteName: "دار صفقات كتابية للنشر والتوزيع",
  booksSection: "المكتبة والإصدارات",
  ebooksSection: "الكتب الإلكترونية",
  accessoriesSection: "الإكسسوارات الأدبية",
  authorsSection: "المؤلفون والكتّاب",
  offersSection: "العروض والباكجات",
  eventsSection: "المعارض والفعاليات",
  distributionSection: "نقاط التوزيع والمكتبات",
  readInAppBtn: "اقرأها رقمياً في تطبيق SAAD",
  buyPaperBtn: "أضف الورقي للسلة",
  confirmWhatsappBtn: "تأكيد الطلب عبر واتساب لتسريع التجهيز",
  similarBooksTitle: "أعمال ممكن تعجبك",
  appPromoTitle: "ليه لازم تثبّت تطبيق SAAD؟",
  appPromoSubtitle: "مكتبتك الكاملة في جيبك — اقرأ كتبك المفضلة والملفات المحلية واسمع أي بودكاست في العالم بكل سهولة."
};

export const DEFAULT_BRANDING = {
  primaryColor: "#C4324B",
  primaryDark: "#A3243A",
  glassBlurPx: 16,
  glassOpacity: 0.82,
  motifOpacity: 0.04,
  logoUrl: "",
  ogImageUrl: "",
  previewImageUrl: "",
  faviconUrl: "",
  appIconUrl: "",
  hero: {
    showText: true,
    badge: "دار صفقات كتابية للنشر والتوزيع",
    title: "كتابك الورقي لحد باب بيتك، والرقمي في تطبيق SAAD",
    subtitle: "لفّ في أحدث الروايات والإصدارات واطلبها بكل سهولة، أو اشترك واقرأها في أي وقت من تطبيقنا."
  },
  appPromo: {
    enabled: true,
    title: "ليه لازم تثبّت تطبيق SAAD؟",
    subtitle: "تجربة قراءة عربية مريحة، بودكاست عالمي من غير تقطيع، ودفتر ملاحظاتك السحابي في مكان واحد.",
    features: [
      "قارئ محترف للكتب المحمية وملفات PDF من غير تقطيع حروف",
      "اسمع وحمّل أي بودكاست في العالم حتى لو النت ضعيف",
      "ملفات شخصية للعائلة وملف آمن للأطفال مع مزامنة فورية"
    ]
  },
  developerCredit: {
    enabled: false,
    prefix: "تطوير وبرمجة",
    name: "راوي الشمال",
    url: ""
  },
  externalSubCenter: {
    enabled: false,
    name: "",
    url: "",
    iconUrl: ""
  }
};

export const Store = {
  user: null,
  userProfile: null,
  subscription: null,
  linkedAuthor: null,
  labels: { ...DEFAULT_LABELS },
  branding: structuredClone(DEFAULT_BRANDING),
  settings: {
    // رمز عرض فقط؛ مصدر الحقيقة إعداد عملة الجسر ويُفرض فوقه عند الإقلاع
    currency: "ج.م",
    currencyCode: "EGP",
    salesWhatsapp: "",
    supportWhatsapp: "",
    siteSubscriptionSalesEnabled: true,
    announcementBar: { enabled: false, text: "", linkUrl: "" },
    visibility: {
      paperBooks: true,
      ebooks: true,
      accessories: true,
      authors: true,
      authorSnippets: true,
      offers: true,
      events: true,
      distribution: true,
      reviews: true
    },
    appLinks: {
      googlePlayUrl: "",
      googlePlayEnabled: false,
      appGalleryUrl: "",
      appGalleryEnabled: false,
      directApkUrl: "",
      directApkEnabled: true,
      deepLinkScheme: "saad://",
      webBaseUrl: ""
    },
    socialLinks: {}
  },
  features: {},
  currencyConfig: null,
  runtime: {
    maintenanceMode: false,
    maintenanceMessage: "بنحدّث الموقع حالياً عشان نرجع لك بتجربة أحلى وأسرع!",
    paymentModeWeb: "whatsapp_cod"
  },
  categories: [],
  catalogStats: { books: 0, authors: 0, verifiedAuthors: 0 },
  tagsIndex: [],
  books: [],
  booksCursor: null,
  hasMoreBooks: false,
  loadingMoreBooks: false,
  accessories: [],
  accessoriesLoaded: false,
  authors: [],
  authorsLoaded: false,
  verifiedAuthorEmails: new Set(),
  bundles: [],
  bundlesLoaded: false,
  events: [],
  eventsLoaded: false,
  contracts: [],
  contractsLoaded: false,
  distributors: [],
  distributorsLoaded: false,
  packages: [],
  packagesLoaded: false,
  paymentMethods: [],
  paymentMethodsLoaded: false,
  autoCoupons: [],
  cart: [],
  favorites: new Set(),
  followedAuthors: new Set(),
  viewMode: readSafeViewMode(),
  listeners: new Set()
};

function readSafeViewMode() {
  try {
    const v = localStorage.getItem(VIEW_MODE_KEY);
    return ["shelf", "grid", "list"].includes(v) ? v : "shelf";
  } catch {
    return "shelf";
  }
}

function deepMerge(target, source) {
  if (!source || typeof source !== "object") return target;
  const out = Array.isArray(target) ? [...target] : { ...target };
  for (const [k, v] of Object.entries(source)) {
    if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object") {
      out[k] = deepMerge(out[k], v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

/* تنقية الكتب العامة (حذف الحقول الخاصة واشتقاق hasEbook)
 * في public-book.js وتُطبق على كل مسار جلب قبل دخول الحالة أو الكاش. */
export { sanitizePublicBook };

export function subscribeStore(fn) {
  Store.listeners.add(fn);
  return () => Store.listeners.delete(fn);
}

export function notifyStore() {
  Store.listeners.forEach((fn) => {
    try { fn(Store); } catch (_) {}
  });
}

export function setBooksViewMode(mode) {
  if (!["shelf", "grid", "list"].includes(mode)) return;
  Store.viewMode = mode;
  try { localStorage.setItem(VIEW_MODE_KEY, mode); } catch (_) {}
  notifyStore();
}

const VIP_CACHE_KEY = "safaqat_vip_cache_v1";
export function expiryMs(v) {
  if (!v) return null;
  if (typeof v === "object") {
    if (typeof v.toDate === "function") return v.toDate().getTime();
    if (Number(v.seconds) > 0) return Number(v.seconds) * 1000;
    return null;
  }
  const ms = Date.parse(v);
  return Number.isNaN(ms) ? null : ms;
}
export function isVipSubscriber() {
  const s = Store.subscription;
  if (s) {
    const expMs = expiryMs(s.expiresAt || s.endDate || s.expiryDate);
    const ok = s.status === "active" && (!expMs || expMs > Date.now());
    try {
      if (ok && Store.user?.uid) localStorage.setItem(VIP_CACHE_KEY, JSON.stringify({ uid: Store.user.uid, exp: expMs ? new Date(expMs).toISOString() : null }));
      else localStorage.removeItem(VIP_CACHE_KEY);
    } catch (_) {}
    return ok;
  }
  /* أثناء تحميل الاشتراك: آخر حالة مؤكدة لنفس الحساب حتى لا تومض الهالة بين التبويبات */
  try {
    const c = JSON.parse(localStorage.getItem(VIP_CACHE_KEY) || "null");
    return Boolean(c && Store.user?.uid && c.uid === Store.user.uid && (!c.exp || Date.parse(c.exp) > Date.now()));
  } catch (_) { return false; }
}

/** مفتاح ميزة من GET /features (R2 الجسر/الكنترول) مع توافق رجعي (انظر features.js). */
export function feature(key) {
  return isFeatureOn(Store.features, key, Store.settings);
}

function applyFeatureChrome() {
  document.body?.classList.toggle("glass-v2", feature("design.glass_v2"));
}

const FEATURES_URL = "https://api.safaqatkitabiya.com/features";

/**
 * قراءة كل المفاتيح العامة من جسر الدار (R2) — مصدر الكنترول الوحيد،
 * لا Firestore. عند النجاح تُستبدل الخريطة كاملة فتنعكس الإخفاءات فوراً؛
 * عند التعذّر تبقى آخر خريطة معروفة (كاش الإقلاع) ولا تُمسح.
 * يعيد { ok, changed, changedKeys }.
 */
let featuresInflight = null;
export async function refreshFeatures({ timeoutMs = 4000 } = {}) {
  if (featuresInflight) return featuresInflight;
  featuresInflight = (async () => {
    let data = null;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try {
        const res = await fetch(FEATURES_URL, { signal: ctrl?.signal });
        if (!res.ok) return { ok: false, changed: false, changedKeys: [] };
        data = await res.json();
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (_) {
      return { ok: false, changed: false, changedKeys: [] };
    }
    if (!data || typeof data !== "object" || !data.flags || typeof data.flags !== "object") {
      return { ok: false, changed: false, changedKeys: [] };
    }
    // عملة المتجر من الجسر مع الميزات: انعكاس فوري بلا انتظار Firestore
    let currencyChanged = false;
    if (data.currency?.baseCurrency) {
      Store.currencyConfig = data.currency;
      currencyChanged = applyCurrencyConfig(Store.settings, data.currency);
    }
    const previewImg = data.previewImageUrl || data.ogImageUrl || data.branding?.previewImageUrl || data.branding?.ogImageUrl || "";
    if (previewImg && previewImg !== Store.branding.ogImageUrl) {
      Store.branding = { ...Store.branding, ogImageUrl: previewImg, previewImageUrl: previewImg };
      applyDynamicBranding();
    }
    const next = normalizeFeatures(data);
    const prev = Store.features || {};
    const changedKeys = [...new Set([...Object.keys(prev), ...Object.keys(next)])]
      .filter((k) => prev[k] !== next[k]);
    Store.features = next;
    applyFeatureChrome();
    if (currencyChanged) notifyStore();
    if (changedKeys.length) {
      saveBootCache();
      notifyStore();
    }
    return { ok: true, changed: changedKeys.length > 0, changedKeys };
  })().finally(() => { featuresInflight = null; });
  return featuresInflight;
}

export function isAuthorVerified(authorIdOrEmail) {
  if (!authorIdOrEmail) return false;
  const low = String(authorIdOrEmail).toLowerCase().trim();
  // verifiedAuthorEmails لا تُبنى إلا من مؤلفين مستوفين الشرطين معاً
  if (Store.verifiedAuthorEmails.has(low)) return true;
  const found = Store.authors.find((a) => a.id === authorIdOrEmail);
  return isStrictlyVerifiedAuthor(found);
}

/** شارة كتاب: سجل مؤلفه الصارم، أو علما الجسر معاً على الكتاب نفسه. */
export function isBookAuthorVerified(book) {
  if (!book) return false;
  if (isAuthorVerified(book.authorId)) return true;
  return book.authorVerified === true && book.authorHasLinkedEmail === true;
}

/**
 * 1. الإقلاع الفوري من التخزين المحلي بصفر انتظار
 */
export function hydrateFromCache() {
  loadGuestCart();
  try {
    const raw = localStorage.getItem(BOOT_CACHE_KEY);
    if (!raw) return;
    const cached = JSON.parse(raw);
    if (cached.labels) Store.labels = deepMerge({ ...DEFAULT_LABELS }, cached.labels);
    if (cached.branding) Store.branding = deepMerge(structuredClone(DEFAULT_BRANDING), cached.branding);
    if (cached.settings) Store.settings = deepMerge(Store.settings, cached.settings);
    if (cached.runtime) Store.runtime = deepMerge(Store.runtime, cached.runtime);
    if (cached.features) Store.features = normalizeFeatures({ flags: cached.features });
    if (Array.isArray(cached.categories)) Store.categories = cached.categories;
    if (Array.isArray(cached.books)) Store.books = cached.books.map(sanitizePublicBook);
    if (Array.isArray(cached.authors)) {
      Store.authors = cached.authors.map(authorForPublicCache);
      rebuildVerifiedEmails();
    }
    if (Array.isArray(cached.packages)) Store.packages = cached.packages;
    if (cached.catalogStats) Store.catalogStats = cached.catalogStats;
    applyDynamicBranding();
    applyFeatureChrome();
  } catch (_) {}
}

function saveBootCache() {
  try {
    localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify({
      labels: Store.labels,
      branding: Store.branding,
      settings: Store.settings,
      runtime: Store.runtime,
      features: Store.features,
      categories: Store.categories,
      books: Store.books.slice(0, 16).map(sanitizePublicBook),
      authors: Store.authors.slice(0, 20).map(authorForPublicCache),
      packages: Store.packages.slice(0, 10),
      catalogStats: Store.catalogStats
    }));
  } catch (_) {}
}

function rebuildVerifiedEmails() {
  Store.verifiedAuthorEmails = new Set(
    Store.authors
      .filter((a) => isStrictlyVerifiedAuthor(a) && a.linkedEmail)
      .map((a) => a.linkedEmail.toLowerCase().trim())
  );
}

const CATALOG_URL = "https://api.safaqatkitabiya.com/catalog/books.json";
let catalogPromise = null;
/** كتالوج الجسر العام: إحصاءات دائماً، وكتب احتياطية كاملة إن تعثّر Firestore.
 * يستهلك صورة المعاينة إن وفّرها الجسر في الحمولة. لا يرمي أبداً. */
export function loadCatalogApi({ timeoutMs = 6000 } = {}) {
  if (catalogPromise) return catalogPromise;
  catalogPromise = (async () => {
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      let data;
      try {
        const res = await fetch(CATALOG_URL, { signal: ctrl?.signal });
        if (!res.ok) return null;
        data = await res.json();
      } finally { if (timer) clearTimeout(timer); }
      if (!data || !Array.isArray(data.books)) return null;
      Store.catalogStats = {
        books: Number(data.count || data.books.length) || 0,
        authors: Number(data.authorsCount) || 0,
        verifiedAuthors: Number(data.verifiedAuthorsCount) || 0
      };
      const previewImg = data.previewImageUrl || data.ogImageUrl || data.branding?.previewImageUrl || data.branding?.ogImageUrl || "";
      if (previewImg && !Store.branding.ogImageUrl) {
        Store.branding = { ...Store.branding, ogImageUrl: previewImg, previewImageUrl: previewImg };
      }
      return data.books.map((b) => sanitizePublicBook({
        ...b,
        coverUrl: b.coverUrl || b.cover || "",
        branchName: b.branchName || b.branch || "",
        pagesCount: b.pagesCount ?? b.pages ?? 0,
        ratingAvg: b.ratingAvg ?? b.rating ?? 0,
        published: true
      })).filter((b) => b.id && b.title);
    } catch (_) { return null; }
  })();
  return catalogPromise;
}

/**
 * 2. تحميل البيانات الأساسية الأولية بخفة (أول دفعة كتب + الإعدادات + الأقسام + الكوبونات + الباقات)
 */
export async function loadInitialCoreData() {
  return runOncePerKey("initial_core", async () => {
    const catalogBooksPromise = loadCatalogApi();
    const [pubSnap, lblSnap, brdSnap, runSnap, , catSnap, tagSnap, booksSnap, authSnap, autoCpSnap, pkgSnap] = await Promise.all([
      getDoc(doc(db, "settings", "public")).catch(() => null),
      getDoc(doc(db, "settings", "labels")).catch(() => null),
      getDoc(doc(db, "settings", "branding")).catch(() => null),
      getDoc(doc(db, "settings", "runtime")).catch(() => null),
      /* الميزات من R2 الجسر عند الإقلاع مباشرة، بالتوازي مع بقية البيانات */
      refreshFeatures(),
      getDocs(collection(db, "categories")).catch(() => ({ docs: [] })),
      getDoc(doc(db, "settings", "tags_index")).catch(() => null),
      getDocs(query(collection(db, "books"), orderBy("createdAt", "desc"), limit(BOOKS_PAGE_SIZE))).catch(() =>
        getDocs(query(collection(db, "books"), limit(BOOKS_PAGE_SIZE))).catch(() => ({ docs: [] }))
      ),
      getDocs(query(collection(db, "authors"), limit(40))).catch(() => ({ docs: [] })),
      getAutoCouponsViaBridge().catch(() => []),
      getDocs(collection(db, "packages")).catch(() => ({ docs: [] }))
    ]);

    if (pubSnap?.exists()) Store.settings = deepMerge(Store.settings, pubSnap.data());
    // إعداد عملة الجسر يغلب أي رمز قديم في settings/public
    if (Store.currencyConfig) applyCurrencyConfig(Store.settings, Store.currencyConfig);
    if (lblSnap?.exists()) Store.labels = deepMerge({ ...DEFAULT_LABELS }, lblSnap.data());
    if (brdSnap?.exists()) Store.branding = deepMerge(structuredClone(DEFAULT_BRANDING), brdSnap.data());
    else if (pubSnap?.exists() && pubSnap.data().logoUrl && !Store.branding.logoUrl) {
      Store.branding.logoUrl = pubSnap.data().logoUrl;
    }
    if (runSnap?.exists()) Store.runtime = deepMerge(Store.runtime, runSnap.data());
    applyFeatureChrome();

    Store.categories = catSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((c) => c.visible !== false)
      .sort((a, b) => Number(a.order ?? 999) - Number(b.order ?? 999));

    Store.tagsIndex = tagSnap?.exists() && Array.isArray(tagSnap.data().tags) ? tagSnap.data().tags : [];

    Store.books = booksSnap.docs
      .map(sanitizePublicBook)
      .filter((b) => b.published !== false);
    Store.booksCursor = booksSnap.docs[booksSnap.docs.length - 1] || null;
    Store.hasMoreBooks = booksSnap.docs.length === BOOKS_PAGE_SIZE;

    /* الكتالوج الاحتياطي: إن عاد Firestore بلا كتب (قواعد/حصة/شبكة) لا تختفي
     * المكتبة — كتب الجسر الكاملة تحل محلها، وتُشتق الأقسام/المؤلفون منها
     * عند غيابهم حتى لا تفرغ الإحصاءات. الإحصاءات تُملأ في كل الأحوال. */
    const catalogBooks = await catalogBooksPromise.catch(() => null);
    if (catalogBooks?.length) {
      // الكتالوج العام هو مصدر الحقيقة للمنشور (154)؛ دفعة Firestore الأولى
      // قد تعود بـ3 منشورة فقط من أول 16 فتخفي المكتبة. ندمج: كتالوج كامل
      // وتفاصيل Firestore فوقه عند التطابق.
      if (catalogBooks.length > Store.books.length) {
        const detail = new Map(Store.books.map((b) => [b.id, b]));
        Store.books = catalogBooks.map((b) => ({ ...b, ...(detail.get(b.id) || {}) }));
        Store.booksCursor = null;
        Store.hasMoreBooks = false;
      }
      if (Store.categories.length === 0) {
        const byCat = new Map();
        for (const b of catalogBooks) {
          if (!b.categoryId || !b.category) continue;
          if (!byCat.has(b.categoryId)) byCat.set(b.categoryId, { id: b.categoryId, name: b.category, branches: [] });
          const cat = byCat.get(b.categoryId);
          if (b.branchId && b.branchName && !cat.branches.some((x) => x.id === b.branchId)) {
            cat.branches.push({ id: b.branchId, name: b.branchName });
          }
        }
        Store.categories = [...byCat.values()];
      }
    }

    Store.authors = authSnap.docs
      .map((d) => normalizePublicAuthor({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar"));
    Store.authorsLoaded = authSnap.docs.length < 40;
    if (Store.authors.length < 40 && catalogBooks?.length) {
      const byAuthor = new Map();
      for (const b of catalogBooks) {
        if (b.authorId && b.authorName && !byAuthor.has(b.authorId)) {
          byAuthor.set(b.authorId, {
            id: b.authorId,
            name: b.authorName,
            isVerified: b.authorVerified === true,
            hasLinkedEmail: b.authorHasLinkedEmail === true
          });
        }
      }
      const known = new Map(Store.authors.map((a) => [a.id, a]));
      Store.authors = [...byAuthor.values()].map((a) => normalizePublicAuthor({ ...a, ...(known.get(a.id) || {}) }));
      Store.authorsLoaded = false; // التفاصيل الكاملة تُجلب عند الحاجة
    }
    rebuildVerifiedEmails();

    Store.autoCoupons = (Array.isArray(autoCpSnap) ? autoCpSnap : [])
      .filter((c) => {
        if (c.active === false) return false;
        // كوبون بعملة أخرى لا يُعلن ولا يُطبق تلقائياً على عملة المتجر
        if (couponCurrencyError(c, Store.settings.currencyCode)) return false;
        if (c.expiresAt && Date.parse(c.expiresAt) <= Date.now()) return false;
        if (Number(c.maxUses || 0) > 0 && Number(c.usedCount || 0) >= Number(c.maxUses)) return false;
        return true;
      });

    Store.packages = pkgSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((p) => p.active !== false)
      .sort((a, b) => Number(a.durationDays || 0) - Number(b.durationDays || 0));
    Store.packagesLoaded = true;

    applyDynamicBranding();
    saveBootCache();
    notifyStore();
  });
}

/**
 * التحميل التدريجي للكتب عند التمرير أو طلب المزيد
 */
export async function loadMoreBooks() {
  if (!Store.hasMoreBooks || Store.loadingMoreBooks || !Store.booksCursor) return [];
  Store.loadingMoreBooks = true;
  try {
    const snap = await getDocs(
      query(collection(db, "books"), orderBy("createdAt", "desc"), startAfter(Store.booksCursor), limit(BOOKS_PAGE_SIZE))
    );
    const added = snap.docs
      .map(sanitizePublicBook)
      .filter((b) => b.published !== false && !Store.books.some((ex) => ex.id === b.id));

    Store.books = [...Store.books, ...added];
    Store.booksCursor = snap.docs[snap.docs.length - 1] || null;
    Store.hasMoreBooks = snap.docs.length === BOOKS_PAGE_SIZE;
    notifyStore();
    return added;
  } catch {
    return [];
  } finally {
    Store.loadingMoreBooks = false;
  }
}

/**
 * جلب كتاب واحد بالمعرّف عند فتح رابطه المباشر من جوجل أو واتساب
 */
export async function ensureBookById(bookId) {
  if (!bookId) return null;
  const existing = Store.books.find((b) => b.id === bookId);
  if (existing) return existing;

  return runOncePerKey(`book:${bookId}`, async () => {
    const again = Store.books.find((b) => b.id === bookId);
    if (again) return again;
    const snap = await getDoc(doc(db, "books", bookId)).catch(() => null);
    if (!snap?.exists()) {
      const catalogBooks = await loadCatalogApi().catch(() => null);
      const fromCatalog = catalogBooks?.find((b) => b.id === bookId) || null;
      if (fromCatalog) Store.books = [fromCatalog, ...Store.books];
      return fromCatalog;
    }
    const book = sanitizePublicBook(snap);
    if (book.published === false) return null;
    Store.books = [book, ...Store.books];
    return book;
  });
}

export async function ensureAuthorById(authorId) {
  if (!authorId) return null;
  const existing = Store.authors.find((a) => a.id === authorId);
  if (existing) return existing;

  return runOncePerKey(`author:${authorId}`, async () => {
    const again = Store.authors.find((a) => a.id === authorId);
    if (again) return again;
    const snap = await getDoc(doc(db, "authors", authorId)).catch(() => null);
    if (!snap?.exists()) return null;
    const au = normalizePublicAuthor({ id: snap.id, ...snap.data() });
    Store.authors = [...Store.authors, au];
    rebuildVerifiedEmails();
    return au;
  });
}

export async function ensureAllAuthors() {
  if (Store.authorsLoaded) return Store.authors;
  return runOncePerKey("all_authors", async () => {
    const snap = await getDocs(collection(db, "authors")).catch(() => ({ docs: [] }));
    Store.authors = snap.docs
      .map((d) => normalizePublicAuthor({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar"));
    Store.authorsLoaded = true;
    rebuildVerifiedEmails();
    return Store.authors;
  });
}

export async function ensureAccessories() {
  if (Store.accessoriesLoaded) return Store.accessories;
  return runOncePerKey("all_accessories", async () => {
    const snap = await getDocs(collection(db, "accessories")).catch(() => ({ docs: [] }));
    Store.accessories = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => x.active !== false);
    Store.accessoriesLoaded = true;
    return Store.accessories;
  });
}

export async function ensureBundles() {
  if (Store.bundlesLoaded) return Store.bundles;
  return runOncePerKey("all_bundles", async () => {
    const snap = await getDocs(collection(db, "bundles")).catch(() => ({ docs: [] }));
    Store.bundles = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((b) => b.active !== false);
    Store.bundlesLoaded = true;
    return Store.bundles;
  });
}

export async function ensureEvents() {
  if (Store.eventsLoaded) return Store.events;
  return runOncePerKey("all_events", async () => {
    const snap = await getDocs(collection(db, "events")).catch(() => ({ docs: [] }));
    Store.events = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((e) => e.active !== false);
    Store.eventsLoaded = true;
    return Store.events;
  });
}

/**
 * تعاقدات الدار المنشورة فقط. الاستعلام مقيد بـ status=="published" حتى لا
 * تصل المسودات للمتصفح أصلاً؛ ويتطلب قواعد Firestore تسمح بقراءة المنشور
 * وفهرساً مركباً status+announcedAt. خلف مفتاح contracts.tab.
 */
export async function ensureContracts() {
  if (!feature("contracts.tab")) return [];
  if (Store.contractsLoaded) return Store.contracts;
  return runOncePerKey("all_contracts", async () => {
    const snap = await getDocs(
      query(collection(db, "contracts"), where("status", "==", "published"), orderBy("announcedAt", "desc"), limit(60))
    ).catch(() => ({ docs: [] }));
    Store.contracts = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) =>
        Number(b.pinned === true) - Number(a.pinned === true) ||
        Number(a.sortOrder ?? 999) - Number(b.sortOrder ?? 999));
    Store.contractsLoaded = true;
    return Store.contracts;
  });
}

export async function ensureContractById(contractId) {
  if (!contractId || !feature("contracts.tab")) return null;
  const existing = Store.contracts.find((c) => c.id === contractId);
  if (existing) return existing;
  return runOncePerKey(`contract:${contractId}`, async () => {
    const snap = await getDoc(doc(db, "contracts", contractId)).catch(() => null);
    if (!snap?.exists()) return null;
    const contract = { id: snap.id, ...snap.data() };
    if (contract.status !== "published") return null;
    Store.contracts = [contract, ...Store.contracts];
    return contract;
  });
}

export async function ensureDistributors() {
  if (Store.distributorsLoaded) return Store.distributors;
  return runOncePerKey("all_distributors", async () => {
    const snap = await getDocs(collection(db, "distribution_points")).catch(() => ({ docs: [] }));
    Store.distributors = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((d) => d.active !== false)
      .sort((a, b) => (a.country || "").localeCompare(b.country || "", "ar"));
    Store.distributorsLoaded = true;
    return Store.distributors;
  });
}

export async function ensurePaymentMethods() {
  if (Store.paymentMethodsLoaded) return Store.paymentMethods;
  return runOncePerKey("all_payment_methods", async () => {
    const snap = await getDocs(collection(db, "payment_methods")).catch(() => ({ docs: [] }));
    Store.paymentMethods = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((m) => m.active !== false)
      .sort((a, b) => Number(a.order ?? 99) - Number(b.order ?? 99));
    Store.paymentMethodsLoaded = true;
    return Store.paymentMethods;
  });
}

/**
 * جلب الكوبون التلقائي النشط حسب النطاق (all / specific_books / packages)
 */
export function getAutoCouponFor(scopeList = ["all"]) {
  return Store.autoCoupons.find((c) => scopeList.includes(c.scope)) || null;
}

/* ============================================================================
 * تطبيق الهوية والألوان والهالات والزجاجية من استوديو المطور لحظياً
 * ========================================================================== */

function sanitizeBrandHex(hex, fallback) {
  const s = String(hex || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return fallback;
}

function hexToRgba(hex, alpha) {
  const clean = sanitizeBrandHex(hex, "#C4324B").slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyDynamicBranding() {
  const root = document.documentElement;
  const b = Store.branding;
  const isDark = root.getAttribute("data-sfq-theme") === "dark";
  const rawPrimary = sanitizeBrandHex(b.primaryColor, "#C4324B");
  const rawDark = sanitizeBrandHex(b.primaryDark, "#A3243A");
  // ترقية درجات الأحمر القديمة والغارنيت الأغمق تلقائياً لهوية Garnet الأخف (المرحلة 7)
  const upPrimary = rawPrimary.toUpperCase();
  const upDark = rawDark.toUpperCase();
  const primary = (upPrimary === "#C62828" || upPrimary === "#9E1B32" || upPrimary === "#9B1C1C") ? "#C4324B" : rawPrimary;
  const dark = (upDark === "#A51D24" || upDark === "#991B1B" || upDark === "#7E1428" || upDark === "#8E1414") ? "#A3243A" : rawDark;

  if (isDark) {
    // في الوضع الداكن لا نطغى بمتغيرات الفاتح inline على :root[data-sfq-theme="dark"]
    for (const prop of ["--brand-500", "--brand-600", "--brand-soft", "--brand-glow", "--brand-surface", "--brand-border", "--brand-halo", "--brand-halo-strong", "--aether-wave-1", "--aether-wave-3"]) {
      root.style.removeProperty(prop);
    }
  } else {
    root.style.setProperty("--brand-500", primary);
    root.style.setProperty("--brand-600", dark);
    root.style.setProperty("--brand-soft", hexToRgba(primary, 0.10));
    root.style.setProperty("--brand-glow", hexToRgba(primary, 0.24));
    root.style.setProperty("--brand-surface", hexToRgba(primary, 0.055));
    root.style.setProperty("--brand-border", hexToRgba(primary, 0.22));
    root.style.setProperty("--brand-halo", hexToRgba(primary, 0.20));
    root.style.setProperty("--brand-halo-strong", hexToRgba(primary, 0.30));
    root.style.setProperty("--aether-wave-1", hexToRgba(primary, 0.08));
    root.style.setProperty("--aether-wave-3", hexToRgba(dark, 0.05));
  }
  root.style.setProperty("--glass-blur", `${Math.max(8, Math.min(24, Number(b.glassBlurPx ?? 16)))}px`);
  root.style.setProperty("--glass-opacity", String(Math.max(0.5, Math.min(0.98, Number(b.glassOpacity ?? 0.82)))));
  root.style.setProperty("--motif-opacity", String(Math.max(0, Math.min(0.12, Number(b.motifOpacity ?? 0.04)))));

  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", isDark ? "#140E10" : primary);

  const previewImg = safeUrl(b.ogImageUrl || b.previewImageUrl || b.shareImageUrl || b.socialImageUrl);
  if (previewImg) {
    if (!b.ogImageUrl) b.ogImageUrl = previewImg;
    document.querySelector('meta[property="og:image"]')?.setAttribute("content", previewImg);
    document.querySelector('meta[name="twitter:image"]')?.setAttribute("content", previewImg);
  }
  const favicon = safeUrl(b.faviconUrl);
  if (favicon) {
    document.getElementById("dynamic-favicon")?.setAttribute("href", favicon);
    document.getElementById("dynamic-apple-icon")?.setAttribute("href", favicon);
  }
}

/* ============================================================================
 * جلسة المستخدم، السلة السحابية، المفضلة، وتنبيهات التوفر (محمية من التكرار)
 * ========================================================================== */

let bridgeHadUser = false;
export async function syncBridgeSession() {
  const u = Store.user;
  if (!u?.getIdToken) return;
  try {
    const token = await u.getIdToken(Boolean(syncBridgeSession._force)); syncBridgeSession._force=false;
    const res = await fetch("https://api.safaqatkitabiya.com/session/bridge", {
      method: "POST", credentials: "include", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        persona: localStorage.getItem("safaqat_assistant_persona_v1") === "rawi" ? "rawi" : "mai",
        personaUpdatedAt: Number(localStorage.getItem("safaqat_assistant_persona_v1_at") || 0),
        visible: (() => { try { return JSON.parse(localStorage.getItem("safaqat_assistant_prefs_v1") || "{}").visible !== false; } catch (_) { return true; } })()
      })
    });
    if (!res.ok) { const d=await res.json().catch(()=>({})); console.warn("[session] bridge POST failed",res.status,d.reason||""); if((syncBridgeSession._tries=(syncBridgeSession._tries||0)+1)<4){syncBridgeSession._force=true; setTimeout(syncBridgeSession,1200*syncBridgeSession._tries);} return; }
    /* تحقق فعلي أن الكوكي قُبل: إن لم تعرفنا الجلسة أعد المحاولة مرة */
    if (res.ok) {
      const me = await fetch("https://api.safaqatkitabiya.com/session/me", { credentials: "include", cache: "no-store" }).catch(() => null);
      if (!me?.ok) { console.warn("[session] cookie not accepted", me?.status); if((syncBridgeSession._tries=(syncBridgeSession._tries||0)+1)<4) setTimeout(syncBridgeSession,1200*syncBridgeSession._tries); }
      else { syncBridgeSession._tries=0; const d=await me.json().catch(()=>null); if(d?.subscription && !Store.subscription){Store.subscription=d.subscription; notifyStore();} }
    }
  } catch (_) {}
}
export async function syncUserSession(firebaseUser) {
  const mySeq = ++sessionSyncSeq;
  const wasUser = bridgeHadUser;
  bridgeHadUser = Boolean(firebaseUser);
  Store.user = firebaseUser || null;
  Store.userProfile = null;
  Store.subscription = null;
  Store.linkedAuthor = null;
  if (firebaseUser?.getIdToken) {
    syncBridgeSession();
    clearInterval(window.__safaqatSessionTimer);
    window.__safaqatSessionTimer = setInterval(syncBridgeSession, 45 * 60 * 1000);
    if (!window.__safaqatSessionFocus) {
      window.__safaqatSessionFocus = () => { if (!document.hidden) syncBridgeSession(); };
      document.addEventListener("visibilitychange", window.__safaqatSessionFocus);
      window.addEventListener("focus", window.__safaqatSessionFocus);
    }
  } else if (wasUser) {
    /* حذف الجلسة والبيانات المحلية الخاصة بالحساب عند خروج فعلي فقط (حماية الأجهزة المشتركة) */
    try {
      localStorage.removeItem(VIP_CACHE_KEY);
      localStorage.removeItem("safaqat_shipping_selection");
      localStorage.removeItem("safaqat_recent_searches");
      sessionStorage.removeItem("safaqat_pending_paypal");
    } catch (_) {}
    window.__safaqatUserDocUnsub?.();
    window.__safaqatUserDocUnsub = null;
    clearInterval(window.__safaqatSessionTimer);
    fetch("https://api.safaqatkitabiya.com/session/bridge", { method: "DELETE", credentials: "include" }).catch(() => {});
  }
  if (!firebaseUser) {
    Store.favorites = new Set();
    Store.followedAuthors = new Set();
    loadGuestCart();
    notifyStore();
    return;
  }

  const email = (firebaseUser.email || "").toLowerCase().trim();
  /* اشتراك مخزن في R2 الجسر: التاج/الهالة لا يتوقفان على حصة Firestore */
  fetch("https://api.safaqatkitabiya.com/session/me",{credentials:"include",cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(d?.subscription&&!Store.subscription&&Store.user?.uid===firebaseUser.uid){Store.subscription=d.subscription;notifyStore();}}).catch(()=>{});
  const userRef = doc(db, "users", firebaseUser.uid);

  const [userSnap, subSnap, cloudCartSnap] = await Promise.all([
    getDoc(userRef).catch(() => null),
    getDoc(doc(db, "subscriptions", email)).catch(() => null),
    getDocs(collection(db, "users", firebaseUser.uid, "cart")).catch(() => ({ docs: [] }))
  ]);

  if (mySeq !== sessionSyncSeq) return;

  if (!userSnap) {
    /* فشل مؤقت في جلب وثيقة المستخدم: لا نكتب مصفوفات favorites/followedAuthors فارغة أبداً */
    Store.userProfile = {
      uid: firebaseUser.uid,
      email,
      displayName: firebaseUser.displayName || email.split("@")[0],
      photoURL: firebaseUser.photoURL || firebaseUser.providerData?.find((p) => p?.photoURL)?.photoURL || "",
      favorites: [],
      followedAuthors: []
    };
  } else if (!userSnap.exists()) {
    const profile = {
      uid: firebaseUser.uid,
      email,
      displayName: firebaseUser.displayName || email.split("@")[0],
      photoURL: firebaseUser.photoURL || firebaseUser.providerData?.find((p) => p?.photoURL)?.photoURL || "",
      favorites: [],
      followedAuthors: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(userRef, profile, { merge: true }).catch(() => {});
    if (mySeq !== sessionSyncSeq) return;
    Store.userProfile = profile;
  } else {
    Store.userProfile = userSnap.data();
  }

  /* صورة الحساب موحدة: استماع لحظي لوثيقة users/{uid} فينعكس أي تغيير فوراً */
  window.__safaqatUserDocUnsub?.();
  window.__safaqatUserDocUnsub = onSnapshot(userRef,(s)=>{ if(s.exists()&&Store.user?.uid===firebaseUser.uid){Store.userProfile={...Store.userProfile,...s.data()};notifyStore();} },()=>{});
  Store.favorites = new Set(Store.userProfile.favorites || []);
  Store.followedAuthors = new Set(Store.userProfile.followedAuthors || []);

  if (subSnap?.exists()) Store.subscription = subSnap.data();
  notifyStore(); // التاج/إدارة الباقة فور معرفة الاشتراك، قبل دمج السلة والمؤلفين

  await ensureAllAuthors();
  if (mySeq !== sessionSyncSeq) return;

  // مطابقة المؤلف ببريده عبر الجسر (authors_private)؛ البريد القديم في
  // الوثيقة العامة احتياط انتقال فقط حتى يكتمل الترحيل.
  const myAuthor = await getMyAuthorViaBridge().catch(() => null);
  if (mySeq !== sessionSyncSeq) return;
  Store.linkedAuthor = (myAuthor
    ? Store.authors.find((a) => a.id === myAuthor.id) ||
      normalizePublicAuthor({ ...myAuthor, hasLinkedEmail: true })
    : Store.authors.find(
        (a) => (a.linkedEmail || "").toLowerCase().trim() === email)) || null;
  if (Store.linkedAuthor && isStrictlyVerifiedAuthor(Store.linkedAuthor)) {
    Store.verifiedAuthorEmails.add(email);
  }

  // دمج سلة الزائر مع السلة السحابية بأمان
  const guestItems = readLocalCart();
  const cloudMap = new Map();
  // سلة سحابية قديمة/معدّلة يدوياً تمر بنفس التنقية: لا سعر <= 0 ولا كمية فوق المخزون
  for (const item of sanitizeCart(cloudCartSnap.docs.map((d) => ({ cartKey: d.id, ...d.data() })))) {
    cloudMap.set(item.cartKey, item);
  }

  for (const gItem of guestItems) {
    const existing = cloudMap.get(gItem.cartKey);
    const cap = gItem.maxQty ?? existing?.maxQty ?? null;
    const merged = existing
      ? { ...existing, qty: clampQty(existing.qty + gItem.qty, cap), maxQty: cap }
      : gItem;
    cloudMap.set(gItem.cartKey, merged);
    await setDoc(doc(db, "users", firebaseUser.uid, "cart", gItem.cartKey), {
      ...merged,
      updatedAt: serverTimestamp()
    }, { merge: true }).catch(() => {});
  }

  if (mySeq !== sessionSyncSeq) return;
  if (guestItems.length > 0) {
    try { localStorage.removeItem(LOCAL_CART_KEY); } catch (_) {}
  }
  Store.cart = Array.from(cloudMap.values());
  notifyStore();
}

function readLocalCart() {
  try { return sanitizeCart(JSON.parse(localStorage.getItem(LOCAL_CART_KEY) || "[]")); } catch { return []; }
}
function loadGuestCart() { Store.cart = readLocalCart(); }
function saveGuestCart() {
  try { localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(Store.cart)); } catch (_) {}
}

export async function addToCart(item) {
  const cartKey = `${item.type || "book"}_${item.id}`;
  const lockKey = `cart:${cartKey}`;
  if (pendingOps.has(lockKey)) return { busy: true };

  pendingOps.add(lockKey);
  try {
    const clean = sanitizeCartItem({ ...item, cartKey });
    if (!clean) {
      // سعر <= 0 أو مخزون معروف صفر: لا يدخل السلة أصلاً
      return { added: false, error: "invalid_price_or_stock" };
    }
    const existingRaw = Store.cart.find((c) => c.cartKey === cartKey);
    const existing = existingRaw ? sanitizeCartItem(existingRaw) : null;
    const cap = resolveStockCap(item) ?? existing?.maxQty ?? null;
    const wanted = (existing ? existing.qty : 0) + clean.qty;
    const entry = {
      ...clean,
      title: clean.title || existing?.title || "",
      image: clean.image || existing?.image || "",
      qty: clampQty(wanted, cap),
      maxQty: cap
    };
    const capped = entry.qty < wanted;

    Store.cart = existingRaw
      ? Store.cart.map((c) => (c.cartKey === cartKey ? entry : c))
      : [...Store.cart, entry];

    if (Store.user) {
      await setDoc(doc(db, "users", Store.user.uid, "cart", cartKey), {
        ...entry,
        updatedAt: serverTimestamp()
      }, { merge: true }).catch(() => {});
    } else {
      saveGuestCart();
    }
    notifyStore();
    return { added: true, entry, capped };
  } finally {
    pendingOps.delete(lockKey);
  }
}

export async function updateCartQty(cartKey, delta) {
  const lockKey = `cart:${cartKey}`;
  if (pendingOps.has(lockKey)) return { busy: true };

  const target = Store.cart.find((c) => c.cartKey === cartKey);
  if (!target) return { missing: true };

  const step = Math.trunc(Number(delta) || 0);
  if (step === 0) return { updated: false, qty: target.qty };
  const wantedQty = Math.floor(Number(target.qty) || 1) + step;
  if (wantedQty <= 0) return await removeFromCart(cartKey);
  const cap = resolveStockCap(target);
  const nextQty = clampQty(wantedQty, cap);

  pendingOps.add(lockKey);
  try {
    const updated = { ...target, qty: nextQty, maxQty: cap };
    Store.cart = Store.cart.map((c) => (c.cartKey === cartKey ? updated : c));

    if (Store.user) {
      await setDoc(doc(db, "users", Store.user.uid, "cart", cartKey), {
        ...updated,
        updatedAt: serverTimestamp()
      }, { merge: true }).catch(() => {});
    } else {
      saveGuestCart();
    }
    notifyStore();
    return { updated: true, qty: nextQty, capped: nextQty < wantedQty };
  } finally {
    pendingOps.delete(lockKey);
  }
}

export async function removeFromCart(cartKey) {
  const lockKey = `cart:${cartKey}`;
  if (pendingOps.has(lockKey)) return { busy: true };

  pendingOps.add(lockKey);
  try {
    Store.cart = Store.cart.filter((c) => c.cartKey !== cartKey);
    if (Store.user) {
      await deleteDoc(doc(db, "users", Store.user.uid, "cart", cartKey)).catch(() => {});
    } else {
      saveGuestCart();
    }
    notifyStore();
    return { removed: true };
  } finally {
    pendingOps.delete(lockKey);
  }
}

export async function clearCart() {
  const lockKey = "cart:clear_all";
  if (pendingOps.has(lockKey)) return { busy: true };

  pendingOps.add(lockKey);
  try {
    const keys = Store.cart.map((c) => c.cartKey);
    Store.cart = [];
    if (Store.user) {
      await Promise.all(keys.map((k) => deleteDoc(doc(db, "users", Store.user.uid, "cart", k)).catch(() => {})));
    } else {
      try { localStorage.removeItem(LOCAL_CART_KEY); } catch (_) {}
    }
    notifyStore();
    return { cleared: true };
  } finally {
    pendingOps.delete(lockKey);
  }
}

export function getCartTotalCount() {
  return Store.cart.reduce((sum, i) => sum + Math.max(0, Math.floor(Number(i.qty) || 0)), 0);
}

export async function toggleFavoriteBook(bookId) {
  if (!Store.user) return { requiresLogin: true };
  const lockKey = `fav:${bookId}`;
  if (pendingOps.has(lockKey)) return { busy: true, added: Store.favorites.has(bookId) };

  pendingOps.add(lockKey);
  try {
    const isFav = Store.favorites.has(bookId);
    if (isFav) {
      Store.favorites.delete(bookId);
      await Promise.all([
        updateDoc(doc(db, "users", Store.user.uid), { favorites: arrayRemove(bookId) }).catch(() => {}),
        updateDoc(doc(db, "books", bookId), { favoritesCount: increment(-1) }).catch(() => {})
      ]);
    } else {
      Store.favorites.add(bookId);
      await Promise.all([
        updateDoc(doc(db, "users", Store.user.uid), { favorites: arrayUnion(bookId) }).catch(() => {}),
        updateDoc(doc(db, "books", bookId), { favoritesCount: increment(1) }).catch(() => {})
      ]);
    }
    notifyStore();
    return { added: !isFav };
  } finally {
    pendingOps.delete(lockKey);
  }
}

export async function toggleFollowAuthor(authorId) {
  if (!Store.user) return { requiresLogin: true };
  const lockKey = `follow:${authorId}`;
  if (pendingOps.has(lockKey)) return { busy: true, following: Store.followedAuthors.has(authorId) };

  pendingOps.add(lockKey);
  try {
    const isFollowing = Store.followedAuthors.has(authorId);
    if (isFollowing) {
      Store.followedAuthors.delete(authorId);
      await Promise.all([
        updateDoc(doc(db, "users", Store.user.uid), { followedAuthors: arrayRemove(authorId) }).catch(() => {}),
        updateDoc(doc(db, "authors", authorId), { followersCount: increment(-1) }).catch(() => {})
      ]);
    } else {
      Store.followedAuthors.add(authorId);
      await Promise.all([
        updateDoc(doc(db, "users", Store.user.uid), { followedAuthors: arrayUnion(authorId) }).catch(() => {}),
        updateDoc(doc(db, "authors", authorId), { followersCount: increment(1) }).catch(() => {})
      ]);
    }
    notifyStore();
    return { following: !isFollowing };
  } finally {
    pendingOps.delete(lockKey);
  }
}

export async function registerStockAlert(book) {
  if (!Store.user) return { requiresLogin: true };
  const lockKey = `alert:${book.id}`;
  if (pendingOps.has(lockKey)) return { busy: true };

  pendingOps.add(lockKey);
  try {
    const alertId = `${book.id}_${Store.user.uid}`;
    await setDoc(doc(db, "stock_alerts", alertId), {
      bookId: book.id,
      bookTitle: book.title,
      userId: Store.user.uid,
      userEmail: (Store.user.email || "").toLowerCase(),
      userName: Store.user.displayName || "قارئ",
      createdAt: serverTimestamp()
    }, { merge: true });
    return { saved: true };
  } finally {
    pendingOps.delete(lockKey);
  }
}

export function recordInterestSignal(book) {
  if (!book) return;
  try {
    const map = JSON.parse(localStorage.getItem(LOCAL_INTERESTS_KEY) || "{}");
    if (book.categoryId || book.category) {
      const k = `cat:${book.categoryId || book.category}`;
      map[k] = (map[k] || 0) + 2;
    }
    if (book.branchId || book.branchName) {
      const k = `br:${book.branchId || book.branchName}`;
      map[k] = (map[k] || 0) + 3;
    }
    if (book.authorId) map[`au:${book.authorId}`] = (map[`au:${book.authorId}`] || 0) + 3;
    (book.tags || [])
      .filter((t) => !/^(إصدارات سنة|كتب مدفوعة|مجاني|الأكثر مبيعاً|مجموعة مؤلفين|جيب|الروايات والقصص)/.test(String(t).trim()))
      .forEach((t) => { map[`tag:${t}`] = (map[`tag:${t}`] || 0) + 1; });
    localStorage.setItem(LOCAL_INTERESTS_KEY, JSON.stringify(map));
  } catch (_) {}
}

export function getInterestMap() {
  try { return JSON.parse(localStorage.getItem(LOCAL_INTERESTS_KEY) || "{}"); } catch { return {}; }
}
