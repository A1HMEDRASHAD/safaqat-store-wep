import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  increment,
  serverTimestamp
} from "./firebase-client.js";

const LOCAL_CART_KEY = "safaqat_guest_cart_v1";
const LOCAL_INTERESTS_KEY = "safaqat_interests_v1";

export const DEFAULT_LABELS = {
  appName: "ص",
  siteName: "دار صفقات كتابية للنشر والتوزيع",
  booksSection: "المكتبة والإصدارات",
  ebooksSection: "الكتب الإلكترونية",
  accessoriesSection: "الإكسسوارات الأدبية",
  authorsSection: "المؤلفون والكتّاب",
  offersSection: "العروض والباكجات",
  eventsSection: "المعارض والفعاليات",
  readInAppBtn: "اقرأ النسخة الإلكترونية في تطبيق ص",
  buyPaperBtn: "أضف النسخة الورقية للسلة",
  confirmWhatsappBtn: "لتسريع طلبك، أكّده عبر الواتساب",
  similarBooksTitle: "أعمال قد تهمك"
};

export const Store = {
  user: null,
  userProfile: null,
  subscription: null,
  linkedAuthor: null,
  labels: { ...DEFAULT_LABELS },
  settings: {
    logoUrl: "",
    currency: "ر.س",
    salesWhatsapp: "",
    supportWhatsapp: "",
    announcementBar: { enabled: false, text: "", linkUrl: "" },
    visibility: {
      paperBooks: true,
      ebooks: true,
      accessories: true,
      authors: true,
      offers: true,
      events: true,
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
    maintenanceMessage: "نقوم حالياً بأعمال تحديث لتحسين تجربتكم، نعود قريباً.",
    paymentModeWeb: "whatsapp_cod"
  },
  books: [],
  accessories: [],
  authors: [],
  bundles: [],
  events: [],
  cart: [],
  favorites: new Set(),
  followedAuthors: new Set(),
  listeners: new Set()
};

export function subscribeStore(fn) {
  Store.listeners.add(fn);
  return () => Store.listeners.delete(fn);
}

export function notifyStore() {
  Store.listeners.forEach((fn) => fn(Store));
}

export async function loadInitialCatalog() {
  const [pubSnap, lblSnap, runSnap, booksSnap, accSnap, authSnap, bndSnap, evSnap] = await Promise.all([
    getDoc(doc(db, "settings", "public")).catch(() => null),
    getDoc(doc(db, "settings", "labels")).catch(() => null),
    getDoc(doc(db, "settings", "runtime")).catch(() => null),
    getDocs(collection(db, "books")).catch(() => ({ docs: [] })),
    getDocs(collection(db, "accessories")).catch(() => ({ docs: [] })),
    getDocs(collection(db, "authors")).catch(() => ({ docs: [] })),
    getDocs(collection(db, "bundles")).catch(() => ({ docs: [] })),
    getDocs(collection(db, "events")).catch(() => ({ docs: [] }))
  ]);

  if (pubSnap?.exists()) {
    Store.settings = {
      ...Store.settings,
      ...pubSnap.data(),
      visibility: { ...Store.settings.visibility, ...(pubSnap.data().visibility || {}) },
      appLinks: { ...Store.settings.appLinks, ...(pubSnap.data().appLinks || {}) },
      announcementBar: { ...Store.settings.announcementBar, ...(pubSnap.data().announcementBar || {}) }
    };
  }
  if (lblSnap?.exists()) {
    Store.labels = { ...DEFAULT_LABELS, ...lblSnap.data() };
  }
  if (runSnap?.exists()) {
    Store.runtime = { ...Store.runtime, ...runSnap.data() };
  }

  Store.books = booksSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((b) => b.published !== false)
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

  Store.accessories = accSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((x) => x.active !== false);

  Store.authors = authSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar"));

  Store.bundles = bndSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((b) => b.active !== false);

  Store.events = evSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((e) => e.active !== false);

  loadGuestCart();
  notifyStore();
}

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
    const newProfile = {
      uid: firebaseUser.uid,
      email,
      displayName: firebaseUser.displayName || email.split("@")[0],
      photoURL: firebaseUser.photoURL || "",
      favorites: [],
      followedAuthors: [],
      interestTags: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(userRef, newProfile, { merge: true }).catch(() => {});
    Store.userProfile = newProfile;
  } else {
    Store.userProfile = userSnap.data();
  }

  Store.favorites = new Set(Store.userProfile.favorites || []);
  Store.followedAuthors = new Set(Store.userProfile.followedAuthors || []);

  if (subSnap?.exists()) {
    Store.subscription = subSnap.data();
  }

  // التحقق هل هذا المستخدم مؤلف مرتبط بحسابه في المنصة
  Store.linkedAuthor = Store.authors.find(
    (a) => (a.linkedEmail || "").toLowerCase().trim() === email
  ) || null;

  // دمج سلة الزائر المحلية مع السلة السحابية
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

  if (guestItems.length > 0) {
    localStorage.removeItem(LOCAL_CART_KEY);
  }

  Store.cart = Array.from(cloudMap.values());
  notifyStore();
}

/* ============================================================================
 * إدارة السلة السحابية / المحلية
 * ========================================================================== */

function readLocalCart() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_CART_KEY) || "[]");
  } catch {
    return [];
  }
}

function loadGuestCart() {
  Store.cart = readLocalCart();
}

function saveGuestCart() {
  localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(Store.cart));
}

export async function addToCart(item) {
  const cartKey = `${item.type}_${item.id}`;
  const existing = Store.cart.find((c) => c.cartKey === cartKey);

  const entry = existing
    ? { ...existing, qty: Number(existing.qty || 1) + Number(item.qty || 1) }
    : {
        cartKey,
        id: item.id,
        type: item.type || "book", // book | accessory | bundle
        title: item.title,
        unitPrice: Number(item.unitPrice || 0),
        image: item.image || "",
        qty: Number(item.qty || 1)
      };

  if (existing) {
    Store.cart = Store.cart.map((c) => (c.cartKey === cartKey ? entry : c));
  } else {
    Store.cart = [...Store.cart, entry];
  }

  if (Store.user) {
    await setDoc(doc(db, "users", Store.user.uid, "cart", cartKey), {
      ...entry,
      updatedAt: serverTimestamp()
    }, { merge: true });
  } else {
    saveGuestCart();
  }

  notifyStore();
}

export async function updateCartQty(cartKey, delta) {
  const target = Store.cart.find((c) => c.cartKey === cartKey);
  if (!target) return;

  const nextQty = Number(target.qty || 1) + delta;
  if (nextQty <= 0) {
    await removeFromCart(cartKey);
    return;
  }

  const updated = { ...target, qty: nextQty };
  Store.cart = Store.cart.map((c) => (c.cartKey === cartKey ? updated : c));

  if (Store.user) {
    await setDoc(doc(db, "users", Store.user.uid, "cart", cartKey), {
      ...updated,
      updatedAt: serverTimestamp()
    }, { merge: true });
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
    await Promise.all(
      keys.map((k) => deleteDoc(doc(db, "users", Store.user.uid, "cart", k)).catch(() => {}))
    );
  } else {
    localStorage.removeItem(LOCAL_CART_KEY);
  }
  notifyStore();
}

export function getCartTotalCount() {
  return Store.cart.reduce((sum, i) => sum + Number(i.qty || 1), 0);
}

/* ============================================================================
 * المفضلة، متابعة المؤلفين، وتتبع الاهتمامات للخوارزمية
 * ========================================================================== */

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

export function recordInterestSignal(book) {
  if (!book) return;
  try {
    const map = JSON.parse(localStorage.getItem(LOCAL_INTERESTS_KEY) || "{}");
    if (book.category) map[`cat:${book.category}`] = (map[`cat:${book.category}`] || 0) + 2;
    if (book.authorId) map[`au:${book.authorId}`] = (map[`au:${book.authorId}`] || 0) + 3;
    (book.tags || []).forEach((t) => {
      map[`tag:${t}`] = (map[`tag:${t}`] || 0) + 1;
    });
    localStorage.setItem(LOCAL_INTERESTS_KEY, JSON.stringify(map));
  } catch (_) {}
}

export function getInterestMap() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_INTERESTS_KEY) || "{}");
  } catch {
    return {};
  }
}
