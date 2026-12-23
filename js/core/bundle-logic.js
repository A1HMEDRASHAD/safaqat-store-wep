/* منطق باكجات الكتب العشوائية الدورية: نقي وقابل للاختبار.
 * الاختيار حتمي داخل اليوم الواحد (بذرة التاريخ + رقم الزيارة + الموضع)،
 * فيتغير كل يوم وعند الرجوع، ويجمع كتباً متقاربة فئة/فرعاً/وسوماً/مؤلفاً. */

export function isBundleEligible(book) {
  if (!book || !book.id || book.published === false) return false;
  // «قريبًا / للاطلاع فقط» بلا سعر وبلا شراء — لا تدخل باكجًا أبدًا
  if (book.publishState === "coming_soon" || book.publishState === "preview_only") return false;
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

/* وسوم ضوضاء (سنوات/أسعار/فئة قديمة/أسماء) لا تصنع تشابهاً حقيقياً */
const NOISE_TAG_RE = /^(إصدارات سنة|كتب مدفوعة|مجاني|الأكثر مبيعاً|مجموعة مؤلفين|جيب|أعمال رقمية|اعمال رقمية|الروايات والقصص|إنتاج شركة)/;

export function meaningfulTags(book) {
  return [...new Set((book?.tags || [])
    .map((t) => String(t).trim())
    .filter((t) => t && !NOISE_TAG_RE.test(t) && t !== book?.authorName))];
}

function sameBranch(a, b) {
  if (a.branchId && b.branchId) return a.branchId === b.branchId;
  const an = a.branchName || a.branch, bn = b.branchName || b.branch;
  return Boolean(an && bn && an === bn);
}
function sameCategory(a, b) {
  if (a.categoryId && b.categoryId) return a.categoryId === b.categoryId;
  return Boolean(a.category && b.category && a.category === b.category);
}

/* تشابه حقيقي: الفرع أولاً، ثم الفئة، ثم الوسوم النظيفة والمؤلف والسلسلة */
export function similarityScore(anchor, book) {
  let score = 0;
  if (sameBranch(anchor, book)) score += 12;
  if (sameCategory(anchor, book)) score += 7;
  if (anchor.authorId && book.authorId === anchor.authorId) score += 5;
  const tags = new Set(meaningfulTags(anchor).map((t) => t.toLowerCase()));
  let tagScore = 0;
  for (const t of meaningfulTags(book)) {
    if (tags.has(t.toLowerCase())) tagScore += t === "سلسلة" ? 2 : 3;
  }
  score += Math.min(9, tagScore);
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
    .map((b) => ({ b, s: similarityScore(anchor, b) }))
    .sort((x, y) => y.s - x.s)
    .map((x) => x.b);
  const strong = ranked.filter((b) => similarityScore(anchor, b) >= 7);
  const fillers = ranked.filter((b) => !strong.includes(b));
  const picks = [anchor, ...[...strong, ...fillers].slice(0, size - 1)];
  // ترتيب العرض: الأقرب للمرساة في المنتصف بصرياً
  return picks.length === 3 ? [picks[1], picks[0], picks[2]] : picks;
}

export function bundleTotal(books) {
  return Number(
    (books || []).reduce((sum, b) => sum + Number(b.paperPrice || 0), 0).toFixed(2)
  );
}
