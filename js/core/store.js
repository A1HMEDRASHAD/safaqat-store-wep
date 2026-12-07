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
  serverTimestamp
} from "./firebase-client.js";

const BOOT_CACHE_KEY = "safaqat_store_boot_cache_v2";
const LOCAL_CART_KEY = "safaqat_guest_cart_v2";
const LOCAL_INTERESTS_KEY = "safaqat_interests_v2";
const VIEW_MODE_KEY = "safaqat_books_view_mode_v2";
const BOOKS_PAGE_SIZE = 16;

export const DEFAULT_LABELS = {
  appName: "ص",
  siteName: "دار صفقات كتابية للنشر والتوزيع",
  booksSection: "المكتبة والإصدارات",
  ebooksSection: "الكتب الإلكترونية",
  accessoriesSection: "الإكسسوارات الأدبية",
  authorsSection: "المؤلفون والكتّاب",
  offersSection: "العروض والباكجات",
  eventsSection: "المعارض والفعاليات",
  distributionSection: "نقاط التوزيع والمكتبات",
  readInAppBtn: "اقرأها رقمياً في تطبيق ص",
  buyPaperBtn: "أضف الورقي للسلة",
  confirmWhatsappBtn: "أكّد طلبك على واتساب عشان نجهزه أسرع",
  similarBooksTitle: "أعمال ممكن تعجبك",
  appPromoTitle: "ليه لازم تثبّت تطبيق ص؟",
  appPromoSubtitle: "مكتبتك الكاملة في جيبك — اقرأ كتبك المفضلة والملفات المحلية واسمع أي بودكاست في العالم بكل سهولة."
};

export const DEFAULT_BRANDING = {
  primaryColor: "#C62828",
  primaryDark: "#A51D24",
  glassBlurPx: 22,
  glassOpacity: 0.78,
  motifOpacity: 0.055,
  logoUrl: "",
  ogImageUrl: "",
  faviconUrl: "",
  appIconUrl: "",
  hero: {
    showText: true,
    badge: "دار صفقات كتابية للنشر والتوزيع",
    title: "كتابك الورقي لحد باب بيتك، والرقمي في تطبيق ص",
    subtitle: "لفّ في أحدث الروايات والإصدارات واطلبها بكل سهولة، أو اشترك واقرأها في أي وقت من تطبيقنا."
  },
  appPromo: {
    enabled: true,
    title: "ليه لازم تثبّت تطبيق ص؟",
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
    currency: "ر.س",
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
      deepLinkScheme: "safaqat://",
      webBaseUrl: ""
    },
    socialLinks: {}
  },
  runtime: {
    maintenanceMode: false,
    maintenanceMessage: "بنحدّث الموقع حالياً عشان نرجع لك بتجربة أحلى وأسرع!",
    paymentModeWeb: "whatsapp_cod"
  },
  categories: [],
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
  viewMode: localStorage.getItem(VIEW_MODE_KEY) || "shelf", // shelf | grid | list
  listeners: new Set()
};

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

/**
 * تنقية بيانات الكتاب لحماية النسخ الرقمية (الموقع العام لا يستدعي ملفات PDF/EPUB أبداً)
 */
function sanitizePublicBook(docSnap) {
  const data = typeof docSnap.data === "function" ? docSnap.data() : docSnap;
  const id = docSnap.id || data.id;
  const { ebookKey, ebookUrl, ...safeFields } = data;
  return {
    id,
    ...safeFields,
    hasDigitalCopy: Boolean(ebookKey || safeFields.availability !== "paper_only")
  };
}

export function subscribeStore(fn) {
  Store.listeners.add(fn);
  return () => Store.listeners.delete(fn);
}

export function notifyStore() {
  Store.listeners.forEach((fn) => fn(Store));
}

export function setBooksViewMode(mode) {
  if (!["shelf", "grid", "list"].includes(mode)) return;
  Store.viewMode = mode;
  try { localStorage.setItem(VIEW_MODE_KEY, mode); } catch (_) {}
  notifyStore();
}

export function isVipSubscriber() {
  const s = Store.subscription;
  if (!s || s.status !== "active") return false;
  if (!s.expiresAt) return true;
  return Date.parse(s.expiresAt) > Date.now();
}

export function isAuthorVerified(authorIdOrEmail) {
  if (!authorIdOrEmail) return false;
  const low = String(authorIdOrEmail).toLowerCase();
  if (Store.verifiedAuthorEmails.has(low)) return true;
  const found = Store.authors.find((a) => a.id === authorIdOrEmail);
  return Boolean(found && (found.isVerified || found.linkedEmail));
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
    if (Array.isArray(cached.categories)) Store.categories = cached.categories;
    if (Array.isArray(cached.books)) Store.books = cached.books;
    if (Array.isArray(cached.authors)) {
      Store.authors = cached.authors;
      rebuildVerifiedEmails();
    }
    applyDynamicBranding();
  } catch (_) {}
}

function saveBootCache() {
  try {
    localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify({
      labels: Store.labels,
      branding: Store.branding,
      settings: Store.settings,
      runtime: Store.runtime,
      categories: Store.categories,
      books: Store.books.slice(0, 16),
      authors: Store.authors.slice(0, 20)
    }));
  } catch (_) {}
}

function rebuildVerifiedEmails() {
  Store.verifiedAuthorEmails = new Set(
    Store.authors
      .filter((a) => (a.isVerified || a.linkedEmail) && a.linkedEmail)
      .map((a) => a.linkedEmail.toLowerCase().trim())
  );
}

/**
 * 2. تحميل البيانات الأساسية الأولية بخفة (أول دفعة كتب + الإعدادات + الأقسام + الكوبونات التلقائية)
 */
export async function loadInitialCoreData() {
  const [pubSnap, lblSnap, brdSnap, runSnap, catSnap, tagSnap, booksSnap, authSnap, autoCpSnap, pkgSnap] = await Promise.all([
    getDoc(doc(db, "settings", "public")).catch(() => null),
    getDoc(doc(db, "settings", "labels")).catch(() => null),
    getDoc(doc(db, "settings", "branding")).catch(() => null),
    getDoc(doc(db, "settings", "runtime")).catch(() => null),
    getDocs(collection(db, "categories")).catch(() => ({ docs: [] })),
    getDoc(doc(db, "settings", "tags_index")).catch(() => null),
    getDocs(query(collection(db, "books"), orderBy("createdAt", "desc"), limit(BOOKS_PAGE_SIZE))).catch(() =>
      getDocs(query(collection(db, "books"), limit(BOOKS_PAGE_SIZE))).catch(() => ({ docs: [] }))
    ),
    getDocs(query(collection(db, "authors"), limit(40))).catch(() => ({ docs: [] })),
    getDocs(query(collection(db, "coupons"), where("autoApply", "==", true))).catch(() => ({ docs: [] })),
    getDocs(collection(db, "packages")).catch(() => ({ docs: [] }))
  ]);

  if (pubSnap?.exists()) Store.settings = deepMerge(Store.settings, pubSnap.data());
  if (lblSnap?.exists()) Store.labels = deepMerge({ ...DEFAULT_LABELS }, lblSnap.data());
  if (brdSnap?.exists()) Store.branding = deepMerge(structuredClone(DEFAULT_BRANDING), brdSnap.data());
  else if (pubSnap?.exists() && pubSnap.data().logoUrl && !Store.branding.logoUrl) {
    Store.branding.logoUrl = pubSnap.data().logoUrl;
  }
  if (runSnap?.exists()) Store.runtime = deepMerge(Store.runtime, runSnap.data());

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

  Store.authors = authSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar"));
  Store.authorsLoaded = authSnap.docs.length < 40;
  rebuildVerifiedEmails();

  Store.autoCoupons = autoCpSnap.docs
    .map((d) => ({ code: d.id, ...d.data() }))
    .filter((c) => {
      if (c.active === false) return false;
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
  const existing = Store.books.find((b) => b.id === bookId);
  if (existing) return existing;
  const snap = await getDoc(doc(db, "books", bookId)).catch(() => null);
  if (!snap?.exists()) return null;
  const book = sanitizePublicBook(snap);
  if (book.published === false) return null;
  Store.books = [book, ...Store.books];
  return book;
}

export async function ensureAuthorById(authorId) {
  const existing = Store.authors.find((a) => a.id === authorId);
  if (existing) return existing;
  const snap = await getDoc(doc(db, "authors", authorId)).catch(() => null);
  if (!snap?.exists()) return null;
  const au = { id: snap.id, ...snap.data() };
  Store.authors = [...Store.authors, au];
  rebuildVerifiedEmails();
  return au;
}

export async function ensureAllAuthors() {
  if (Store.authorsLoaded) return Store.authors;
  const snap = await getDocs(collection(db, "authors")).catch(() => ({ docs: [] }));
  Store.authors = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar"));
  Store.authorsLoaded = true;
  rebuildVerifiedEmails();
  return Store.authors;
}

export async function ensureAccessories() {
  if (Store.accessoriesLoaded) return Store.accessories;
  const snap = await getDocs(collection(db, "accessories")).catch(() => ({ docs: [] }));
  Store.accessories = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => x.active !== false);
  Store.accessoriesLoaded = true;
  return Store.accessories;
}

export async function ensureBundles() {
  if (Store.bundlesLoaded) return Store.bundles;
  const snap = await getDocs(collection(db, "bundles")).catch(() => ({ docs: [] }));
  Store.bundles = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((b) => b.active !== false);
  Store.bundlesLoaded = true;
  return Store.bundles;
}

export async function ensureEvents() {
  if (Store.eventsLoaded) return Store.events;
  const snap = await getDocs(collection(db, "events")).catch(() => ({ docs: [] }));
  Store.events = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((e) => e.active !== false);
  Store.eventsLoaded = true;
  return Store.events;
}

export async function ensureDistributors() {
  if (Store.distributorsLoaded) return Store.distributors;
  const snap = await getDocs(collection(db, "distribution_points")).catch(() => ({ docs: [] }));
  Store.distributors = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((d) => d.active !== false)
    .sort((a, b) => (a.country || "").localeCompare(b.country || "", "ar"));
  Store.distributorsLoaded = true;
  return Store.distributors;
}

export async function ensurePaymentMethods() {
  if (Store.paymentMethodsLoaded) return Store.paymentMethods;
  const snap = await getDocs(collection(db, "payment_methods")).catch(() => ({ docs: [] }));
  Store.paymentMethods = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((m) => m.active !== false)
    .sort((a, b) => Number(a.order ?? 99) - Number(b.order ?? 99));
  Store.paymentMethodsLoaded = true;
  return Store.paymentMethods;
}

/**
 * جلب الكوبون التلقائي النشط حسب النطاق (all / specific_books / packages)
 */
export function getAutoCouponFor(scopeList = ["all"]) {
  return Store.autoCoupons.find((c) => scopeList.includes(c.scope)) || null;
}

/* ============================================================================
 * تطبيق الهوية والألوان والزجاجية من استوديو المطور لحظياً
 * ========================================================================== */

function hexToRgba(hex, alpha) {
  const clean = String(hex || "#C62828").replace("#", "");
  if (clean.length !== 6) return `rgba(198, 40, 40, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyDynamicBranding() {
  const root = document.documentElement;
  const b = Store.branding;
  const primary = b.primaryColor || "#C62828";
  const dark = b.primaryDark || "#A51D24";

  root.style.setProperty("--brand-500", primary);
  root.style.setProperty("--brand-600", dark);
  root.style.setProperty("--brand-soft", hexToRgba(primary, 0.1));
  root.style.setProperty("--brand-glow", hexToRgba(primary, 0.28));
  root.style.setProperty("--glass-blur", `${Number(b.glassBlurPx ?? 22)}px`);
  root.style.setProperty("--glass-opacity", String(Number(b.glassOpacity ?? 0.78)));
  root.style.setProperty("--motif-opacity", String(Number(b.motifOpacity ?? 0.055)));

  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", primary);

  if (b.faviconUrl) {
    document.getElementById("dynamic-favicon")?.setAttribute("href", b.faviconUrl);
    document.getElementById("dynamic-apple-icon")?.setAttribute("href", b.faviconUrl);
  }
}

/* ============================================================================
 * جلسة المستخدم، السلة السحابية، المفضلة، وتنبيهات التوفر
 * ========================================================================== */

export async function syncUserSession(firebaseUser) {
  Store.user = firebaseUser || null;
  Store.userProfile = null;
  Store.subscription = null;
  Store.linkedAuthor = null;

  if (!firebaseUser) {
    Store.favorites = new Set();
    Store.followedAuthors = new Set();
    loadGuestCart();
    notifyStore();
    return;
  }

  const email = (firebaseUser.email || "").toLowerCase().trim();
  const userRef = doc(db, "users", firebaseUser.uid);

  const [userSnap, subSnap, cloudCartSnap] = await Promise.all([
    getDoc(userRef).catch(() => null),
    getDoc(doc(db, "subscriptions", email)).catch(() => null),
    getDocs(collection(db, "users", firebaseUser.uid, "cart")).catch(() => ({ docs: [] }))
  ]);

  if (!userSnap?.exists()) {
    const profile = {
      uid: firebaseUser.uid,
      email,
      displayName: firebaseUser.displayName || email.split("@")[0],
      photoURL: firebaseUser.photoURL || "",
      favorites: [],
      followedAuthors: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(userRef, profile, { merge: true }).catch(() => {});
    Store.userProfile = profile;
  } else {
    Store.userProfile = userSnap.data();
  }

  Store.favorites = new Set(Store.userProfile.favorites || []);
  Store.followedAuthors = new Set(Store.userProfile.followedAuthors || []);

  if (subSnap?.exists()) Store.subscription = subSnap.data();

  await ensureAllAuthors();
  Store.linkedAuthor = Store.authors.find(
    (a) => (a.linkedEmail || "").toLowerCase().trim() === email
  ) || null;

  // دمج سلة الزائر مع السلة السحابية
  const guestItems = readLocalCart();
  const cloudMap = new Map();
  cloudCartSnap.docs.forEach((d) => cloudMap.set(d.id, { cartKey: d.id, ...d.data() }));

  for (const gItem of guestItems) {
    const existing = cloudMap.get(gItem.cartKey);
    const merged = existing
      ? { ...existing, qty: Number(existing.qty || 1) + Number(gItem.qty || 1) }
      : gItem;
    cloudMap.set(gItem.cartKey, merged);
    await setDoc(doc(db, "users", firebaseUser.uid, "cart", gItem.cartKey), {
      ...merged,
      updatedAt: serverTimestamp()
    }, { merge: true }).catch(() => {});
  }

  if (guestItems.length > 0) localStorage.removeItem(LOCAL_CART_KEY);
  Store.cart = Array.from(cloudMap.values());
  notifyStore();
}

function readLocalCart() {
  try { return JSON.parse(localStorage.getItem(LOCAL_CART_KEY) || "[]"); } catch { return []; }
}
function loadGuestCart() { Store.cart = readLocalCart(); }
function saveGuestCart() { localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(Store.cart)); }

export async function addToCart(item) {
  const cartKey = `${item.type}_${item.id}`;
  const existing = Store.cart.find((c) => c.cartKey === cartKey);
  const entry = existing
    ? { ...existing, qty: Number(existing.qty || 1) + Number(item.qty || 1) }
    : {
        cartKey,
        id: item.id,
        type: item.type || "book",
        title: item.title,
        unitPrice: Number(item.unitPrice || 0),
        image: item.image || "",
        qty: Number(item.qty || 1)
      };

  Store.cart = existing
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
}

export async function updateCartQty(cartKey, delta) {
  const target = Store.cart.find((c) => c.cartKey === cartKey);
  if (!target) return;
  const nextQty = Number(target.qty || 1) + delta;
  if (nextQty <= 0) return await removeFromCart(cartKey);

  const updated = { ...target, qty: nextQty };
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
}

export async function removeFromCart(cartKey) {
  Store.cart = Store.cart.filter((c) => c.cartKey !== cartKey);
  if (Store.user) {
    await deleteDoc(doc(db, "users", Store.user.uid, "cart", cartKey)).catch(() => {});
  } else {
    saveGuestCart();
  }
  notifyStore();
}

export async function clearCart() {
  const keys = Store.cart.map((c) => c.cartKey);
  Store.cart = [];
  if (Store.user) {
    await Promise.all(keys.map((k) => deleteDoc(doc(db, "users", Store.user.uid, "cart", k)).catch(() => {})));
  } else {
    localStorage.removeItem(LOCAL_CART_KEY);
  }
  notifyStore();
}

export function getCartTotalCount() {
  return Store.cart.reduce((sum, i) => sum + Number(i.qty || 1), 0);
}

export async function toggleFavoriteBook(bookId) {
  if (!Store.user) return { requiresLogin: true };
  const isFav = Store.favorites.has(bookId);
  if (isFav) {
    Store.favorites.delete(bookId);
    await updateDoc(doc(db, "users", Store.user.uid), { favorites: arrayRemove(bookId) }).catch(() => {});
    await updateDoc(doc(db, "books", bookId), { favoritesCount: increment(-1) }).catch(() => {});
  } else {
    Store.favorites.add(bookId);
    await updateDoc(doc(db, "users", Store.user.uid), { favorites: arrayUnion(bookId) }).catch(() => {});
    await updateDoc(doc(db, "books", bookId), { favoritesCount: increment(1) }).catch(() => {});
  }
  notifyStore();
  return { added: !isFav };
}

export async function toggleFollowAuthor(authorId) {
  if (!Store.user) return { requiresLogin: true };
  const isFollowing = Store.followedAuthors.has(authorId);
  if (isFollowing) {
    Store.followedAuthors.delete(authorId);
    await updateDoc(doc(db, "users", Store.user.uid), { followedAuthors: arrayRemove(authorId) }).catch(() => {});
    await updateDoc(doc(db, "authors", authorId), { followersCount: increment(-1) }).catch(() => {});
  } else {
    Store.followedAuthors.add(authorId);
    await updateDoc(doc(db, "users", Store.user.uid), { followedAuthors: arrayUnion(authorId) }).catch(() => {});
    await updateDoc(doc(db, "authors", authorId), { followersCount: increment(1) }).catch(() => {});
  }
  notifyStore();
  return { following: !isFollowing };
}

export async function registerStockAlert(book) {
  if (!Store.user) return { requiresLogin: true };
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
}

export function recordInterestSignal(book) {
  if (!book) return;
  try {
    const map = JSON.parse(localStorage.getItem(LOCAL_INTERESTS_KEY) || "{}");
    if (book.categoryId || book.category) {
      const k = `cat:${book.categoryId || book.category}`;
      map[k] = (map[k] || 0) + 2;
    }
    if (book.authorId) map[`au:${book.authorId}`] = (map[`au:${book.authorId}`] || 0) + 3;
    (book.tags || []).forEach((t) => { map[`tag:${t}`] = (map[`tag:${t}`] || 0) + 1; });
    localStorage.setItem(LOCAL_INTERESTS_KEY, JSON.stringify(map));
  } catch (_) {}
}

export function getInterestMap() {
  try { return JSON.parse(localStorage.getItem(LOCAL_INTERESTS_KEY) || "{}"); } catch { return {}; }
}
