/* منطق باكجات الكتب العشوائية الدورية: نقي وقابل للاختبار.
 * الاختيار حتمي داخل اليوم الواحد (بذرة التاريخ + رقم الزيارة + الموضع)،
 * فيتغير كل يوم وعند الرجوع، ويجمع كتباً متقاربة فئة/فرعاً/وسوماً/مؤلفاً. */

export function isBundleEligible(book) {
  if (!book || !book.id || book.published === false) return false;
  const availability = book.availability;
  if (availability && availability !== "both" && availability !== "paper_only") return false;
  if (!(Number(book.paperPrice) > 0)) return false;
  if (Number(book.paperStock ?? 1) <= 0) return false;
  return true;
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rand) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function similarity(anchor, book) {
  let score = 0;
  if (anchor.categoryId && book.categoryId === anchor.categoryId) score += 4;
  else if (anchor.category && book.category === anchor.category) score += 4;
  if (anchor.branchId && book.branchId === anchor.branchId) score += 3;
  if (anchor.authorId && book.authorId === anchor.authorId) score += 2;
  const tags = new Set((anchor.tags || []).map((t) => String(t).toLowerCase()));
  for (const t of book.tags || []) if (tags.has(String(t).toLowerCase())) score += 2;
  return score;
}

/**
 * يبني باكجاً من 3 كتب متقاربة.
 * seedKey: مفتاح الدورية (تاريخ + زيارة + موضع + فئة).
 * excludeIds: كتب ظهرت في باكجات أخرى بالصفحة نفسها حتى لا تتكرر.
 */
export function pickBookBundle(books, { seedKey = "", excludeIds = new Set(), size = 3 } = {}) {
  const pool = (Array.isArray(books) ? books : []).filter(
    (b) => isBundleEligible(b) && !excludeIds.has(b.id)
  );
  if (pool.length < size) return [];
  const rand = mulberry32(hashSeed(String(seedKey)));
  const withCover = pool.filter((b) => b.coverUrl);
  const anchorPool = withCover.length >= size ? withCover : pool;
  const anchor = anchorPool[Math.floor(rand() * anchorPool.length)];
  const rest = pool.filter((b) => b.id !== anchor.id);
  const ranked = shuffled(rest, rand)
    .map((b) => ({ b, s: similarity(anchor, b) }))
    .sort((x, y) => y.s - x.s)
    .map((x) => x.b);
  const picks = [anchor, ...ranked.slice(0, size - 1)];
  // ترتيب العرض: الأقرب للمرساة في المنتصف بصرياً
  return picks.length === 3 ? [picks[1], picks[0], picks[2]] : picks;
}

export function bundleTotal(books) {
  return Number(
    (books || []).reduce((sum, b) => sum + Number(b.paperPrice || 0), 0).toFixed(2)
  );
}
