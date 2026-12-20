/* ============================================================================
 * js/modules/quote-bar.js
 * شريط الاقتباس الأدبي النحيف تحت البنر مباشرة
 * - يتبدّل تلقائياً كل دقيقتين تماماً (120,000 مللي ثانية)
 * - يتوقف مؤقتاً عند التمرير (hover) أو التركيز (focus) أو إخفاء التبويب
 * - مصفوفة اقتباسات أدبية وقرائية قابلة للتحرير بسهولة مع نسبة القائل عند توفرها
 * ========================================================================== */

import { refreshIcons, escapeHtml } from "../core/ui.js";
import { getLanguage, t } from "../i18n.js";

export const QUOTE_INTERVAL_MS = 120000; // دقيقتان تماماً (120 ثانية)

/**
 * مصفوفة الاقتباسات القابلة للتحرير — أضف أو عدّل بحرية
 * اترك الحقل author فارغاً ("") أو null عند عدم وجود نسبة قائل
 */
export const LITERARY_QUOTES = [
  {
    text: "أَعَزُّ مَكانٍ في الدُنى سَرجُ سابِحٍ، وَخَيرُ جَليسٍ في الزَمانِ كِتابُ.",
    author: "أبو الطيب المتنبي",
    textEn: "The noblest place in the world is the saddle of a swift steed, and the best companion of all time is a book.", textTr: "Dünyada en değerli yer hızlı bir atın eyeridir, zamanın en iyi arkadaşı ise bir kitaptır.", authorEn: "Abu al-Tayyib al-Mutanabbi", authorTr: "Ebu't-Tayyib el-Mütenebbi"
  },
  {
    text: "الكتاب هو الجليس الذي لا يُطريك، والصديق الذي لا يُغريك، والرفيق الذي لا يملّك.",
    author: "الجاحظ",
    textEn: "A book is the companion who never flatters you, the friend who never tempts you astray, and the mate who never tires of you.", textTr: "Kitap, sizi pohpohlamayan bir yoldaş, ayartmayan bir dost ve sizden hiç bıkmayan bir arkadaştır.", authorEn: "Al-Jahiz", authorTr: "Cahiz"
  },
  {
    text: "القراءة تصنع إنساناً كاملاً، والمشورة تصنع إنساناً مستعداً، والكتابة تصنع إنساناً دقيقاً.",
    author: "فرانسيس بيكون",
    textEn: "Reading makes a full man, conference a ready man, and writing an exact man.", textTr: "Okuma insanı olgunlaştırır, tartışma hazırlar, yazma ise kesinleştirir.", authorEn: "Francis Bacon", authorTr: "Francis Bacon"
  },
  {
    text: "غرفة بلا كتب كجسد بلا روح.",
    author: "شيشرون",
    textEn: "A room without books is like a body without a soul.", textTr: "Kitapsız bir oda, ruhsuz bir beden gibidir.", authorEn: "Cicero", authorTr: "Çiçero"
  },
  {
    text: "القارئ يعيش ألف حياة قبل أن يموت، أما الذي لا يقرأ فيعيش حياة واحدة.",
    author: "جورج ر. ر. مارتن",
    textEn: "A reader lives a thousand lives before he dies; the man who never reads lives only one.", textTr: "Bir okur ölmeden önce bin hayat yaşar; hiç okumayan ise yalnızca bir hayat yaşar.", authorEn: "George R. R. Martin", authorTr: "George R. R. Martin"
  },
  {
    text: "الكتب هي ثروة العالم المخزونة، وأفضل إرث للأجيال والأمم.",
    author: "هنري ديفيد ثورو",
    textEn: "Books are the treasured wealth of the world and the fittest inheritance of generations and nations.", textTr: "Kitaplar dünyanın saklı hazinesidir; kuşakların ve ulusların en uygun mirasıdır.", authorEn: "Henry David Thoreau", authorTr: "Henry David Thoreau"
  },
  {
    text: "كل كتاب جديد نافذة هادئة تُفتح على عالم لم نكن لنراه من مكاننا.",
    author: "",
    textEn: "Every new book is a quiet window opening onto a world we could never have seen from where we stand.", textTr: "Her yeni kitap, bulunduğumuz yerden göremeyeceğimiz bir dünyaya açılan sessiz bir penceredir.", authorEn: "", authorTr: ""
  },
  {
    text: "في كل صفحة تقلبها أثرٌ يبقى في لغتك، وذائقتك، وطريقتك في رؤية الأشياء.",
    author: "",
    textEn: "Every page you turn leaves a trace in your language, your taste, and the way you see things.", textTr: "Çevirdiğiniz her sayfa, dilinizde, zevkinizde ve şeyleri görme biçiminizde bir iz bırakır.", authorEn: "", authorTr: ""
  }
];



/* ============================================================================
 * اقتباسات ذكية: لغة (textEn/textTr/authorEn/authorTr ثم قاموس i18n ثم
 * العربية)، كاش محلي للعمل دون اتصال، تحديث دفعات سحابية، تدوير بلا تكرار
 * (حقيبة خلط موزونة)، وتسجيل ذوق محلي فقط من المفضلة/السلة/الفئات —
 * لا يُرسل أي بيان ذوق أو هوية لأي خادم.
 * ========================================================================== */
export const QUOTES_CACHE_KEY = "saad-quotes-cache-v1";
export const QUOTES_SEEN_KEY = "saad-quotes-seen-v1";
export const QUOTES_URL = "https://api.safaqatkitabiya.com/catalog/quotes.json";
const QUOTES_CACHE_MAX = 200;

const cleanStr = (v) => String(v ?? "").trim();
const cleanList = (v) => (Array.isArray(v) ? v : cleanStr(v) ? [v] : [])
  .map(cleanStr).filter(Boolean).slice(0, 12);

export function normalizeQuote(raw) {
  if (!raw || typeof raw !== "object") return null;
  const text = cleanStr(raw.text);
  if (!text) return null;
  const q = { text, author: cleanStr(raw.author) };
  for (const k of ["textEn", "textTr", "authorEn", "authorTr", "source", "category"]) {
    if (cleanStr(raw[k])) q[k] = cleanStr(raw[k]);
  }
  const tags = cleanList(raw.tags);
  if (tags.length) q.tags = tags;
  const categories = cleanList(raw.categories);
  if (categories.length) q.categories = categories;
  if (raw.verified === true) q.verified = true;
  return q;
}

export function quoteTextFor(item, lang = getLanguage()) {
  if (!item) return "";
  if (lang === "en" && cleanStr(item.textEn)) return item.textEn;
  if (lang === "tr" && cleanStr(item.textTr)) return item.textTr;
  if (lang !== "ar") return t(item.text, lang); // بذور القاموس، وإلا العربية
  return item.text;
}
export function quoteAuthorFor(item, lang = getLanguage()) {
  if (!item) return "";
  if (lang === "en" && cleanStr(item.authorEn)) return item.authorEn;
  if (lang === "tr" && cleanStr(item.authorTr)) return item.authorTr;
  return cleanStr(item.author);
}

/* مدة التدوير من الكنترول (settings/quotes.rotationSeconds) إن وصلت في
 * حمولة الجسر بأي موضع معقول؛ محصورة 15ث..ساعة، وإلا الافتراضي دقيقتان. */
export function parseRotationSeconds(data) {
  const v = Number(data?.rotationSeconds ?? data?.settings?.quotes?.rotationSeconds
    ?? data?.settings?.rotationSeconds ?? data?.quotesRotationSeconds);
  return Number.isFinite(v) && v >= 15 && v <= 3600 ? Math.round(v) : null;
}

export function mergeQuotes(base, incoming) {
  const seen = new Set(); const out = [];
  for (const raw of [...(base || []), ...(incoming || [])]) {
    const q = normalizeQuote(raw);
    if (!q || seen.has(q.text)) continue;
    seen.add(q.text); out.push(q);
    if (out.length >= QUOTES_CACHE_MAX) break;
  }
  return out;
}

export function parseQuotesPayload(data) {
  const cloud = (Array.isArray(data?.quotes) ? data.quotes : [])
    .filter((q) => q && q.verified === true);
  return { quotes: mergeQuotes(LITERARY_QUOTES, cloud), rotationSeconds: parseRotationSeconds(data) };
}

function storageOrNull(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch (_) { return null; }
}
export function readCachedQuotes(storage) {
  try {
    const raw = storageOrNull(storage)?.getItem(QUOTES_CACHE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    const quotes = mergeQuotes(LITERARY_QUOTES, Array.isArray(data?.quotes) ? data.quotes : []);
    return { quotes, rotationSeconds: parseRotationSeconds(data), at: Number(data?.at) || 0 };
  } catch (_) { return { quotes: [...LITERARY_QUOTES], rotationSeconds: null, at: 0 }; }
}
export function writeCachedQuotes(quotes, rotationSeconds, storage) {
  try {
    storageOrNull(storage)?.setItem(QUOTES_CACHE_KEY, JSON.stringify({
      at: Date.now(), rotationSeconds: parseRotationSeconds({ rotationSeconds }),
      quotes: mergeQuotes([], quotes).slice(0, QUOTES_CACHE_MAX)
    }));
  } catch (_) {}
}

/* تحديث دفعة سحابية: نجاح -> دمج+كاش؛ فشل/انقطاع -> الكاش المحلي ثم البذور. */
export async function refreshQuotes({ fetchFn, url = QUOTES_URL, storage } = {}) {
  const cached = readCachedQuotes(storage);
  try {
    const doFetch = fetchFn || ((u) => fetch(u));
    const res = await doFetch(url);
    if (!res?.ok) return { ...cached, source: "cache", changed: false };
    const parsed = parseQuotesPayload(await res.json());
    const rotationSeconds = parsed.rotationSeconds ?? cached.rotationSeconds;
    writeCachedQuotes(parsed.quotes, rotationSeconds, storage);
    const sig = (qs) => qs.map((q) => q.text).join("\u0001");
    return { quotes: parsed.quotes, rotationSeconds, at: Date.now(), source: "cloud",
             changed: sig(parsed.quotes) !== sig(cached.quotes) || rotationSeconds !== cached.rotationSeconds };
  } catch (_) { return { ...cached, source: "cache", changed: false }; }
}

/* ذوق محلي: أوزان فئات/وسوم/مؤلفين من كتب المفضلة (×3) والسلة (×2) فقط. */
export function buildTasteProfile({ books = [], favorites, cart = [] } = {}) {
  const byId = new Map((books || []).map((b) => [String(b?.id), b]));
  const profile = { categories: {}, tags: {}, authors: {} };
  const bump = (bag, key, w) => { const k = cleanStr(key).toLowerCase(); if (k) bag[k] = (bag[k] || 0) + w; };
  const addBook = (book, w) => {
    if (!book) return;
    bump(profile.categories, book.category, w);
    bump(profile.categories, book.branchName, w);
    (book.tags || []).forEach((tag) => bump(profile.tags, tag, w));
    bump(profile.authors, book.authorName || book.author, w);
  };
  const favIds = favorites instanceof Set ? [...favorites] : (favorites || []);
  favIds.forEach((id) => addBook(byId.get(String(id)), 3));
  (cart || []).forEach((item) => addBook(byId.get(String(item?.id)) || item, 2));
  return profile;
}

export function scoreQuote(item, taste) {
  if (!item || !taste) return 0;
  let score = 0;
  const cats = [item.category, ...(item.categories || [])];
  for (const c of cats) score += (taste.categories?.[cleanStr(c).toLowerCase()] || 0) * 2;
  for (const tag of item.tags || []) {
    score += (taste.tags?.[cleanStr(tag).toLowerCase()] || 0) * 2;
    score += taste.categories?.[cleanStr(tag).toLowerCase()] || 0;
  }
  score += (taste.authors?.[cleanStr(item.author).toLowerCase()] || 0) * 3;
  if (item.source) score += taste.authors?.[cleanStr(item.source).toLowerCase()] || 0;
  return score;
}

export function quoteHash(text) {
  let h = 5381; const s = String(text || "");
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/* ترتيب حقيبة بلا تكرار: أخذ عينات موزونة دون إحلال (ذوق أعلى = أبكر غالباً)
 * مع إقصاء المشاهَد مؤخراً ما دامت هناك بدائل. */
export function orderQuotes(quotes, taste, seenHashes = [], rand = Math.random) {
  const list = mergeQuotes([], quotes);
  const seen = new Set(seenHashes);
  const fresh = list.filter((q) => !seen.has(quoteHash(q.text)));
  const pool = fresh.length ? fresh : list;
  return pool
    .map((q) => ({ q, key: Math.pow(Math.max(rand(), 1e-9), 1 / (1 + scoreQuote(q, taste))) }))
    .sort((a, b) => b.key - a.key)
    .map((x) => x.q);
}

function readSeenHashes() {
  try { const v = JSON.parse(localStorage.getItem(QUOTES_SEEN_KEY) || "[]"); return Array.isArray(v) ? v : []; }
  catch (_) { return []; }
}
function markSeen(item) {
  try {
    const seen = readSeenHashes().filter((h) => h !== quoteHash(item.text));
    seen.push(quoteHash(item.text));
    localStorage.setItem(QUOTES_SEEN_KEY, JSON.stringify(seen.slice(-300)));
  } catch (_) {}
}

let sharedBag = [], sharedBagSig = "", sharedCurrent = null;
function nextQuote(quotes, taste) {
  const sig = quotes.map((q) => quoteHash(q.text)).join(",");
  if (sig !== sharedBagSig) { sharedBag = []; sharedBagSig = sig; }
  if (!sharedBag.length) {
    sharedBag = orderQuotes(quotes, taste, readSeenHashes());
    /* لا تكرار فوري عند إعادة ملء الحقيبة */
    if (sharedBag.length > 1 && sharedCurrent && sharedBag[0].text === sharedCurrent.text) {
      [sharedBag[0], sharedBag[1]] = [sharedBag[1], sharedBag[0]];
    }
  }
  sharedCurrent = sharedBag.shift() || quotes[0] || null;
  if (sharedCurrent) markSeen(sharedCurrent);
  return sharedCurrent;
}

/* محرك تدوير مشترك: شريط نحيف لبقية الصفحات + اقتباس هيرو الرئيسية.
   المؤشر مشترك حتى لا يقفز الاقتباس عند التنقل بين الرئيسية وبقية الصفحات. */
let activeQuoteController = null;
let activeHeroController = null;

export function cleanupQuoteBar() {
  if (activeQuoteController) { activeQuoteController.destroy(); activeQuoteController = null; }
}
export function cleanupHeroQuote() {
  if (activeHeroController) { activeHeroController.destroy(); activeHeroController = null; }
}

function createRotator(hostEl, { quotes, intervalMs, contentEl, paint, taste, extraListeners = [] }) {
  let remainingMs = intervalMs;
  let timerStartedAt = 0, timerId = null, fadeTimerId = null;
  let isHovered = false, isFocused = false, destroyed = false;

  const transitionToNext = () => {
    if (destroyed || !contentEl) return;
    if (fadeTimerId) clearTimeout(fadeTimerId);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { paint(nextQuote(quotes, taste)); return; }
    contentEl.classList.add("is-fading");
    fadeTimerId = setTimeout(() => {
      if (destroyed) return;
      paint(nextQuote(quotes, taste));
      contentEl.classList.remove("is-fading");
    }, 320);
  };
  const clearScheduled = () => { if (timerId !== null) { clearTimeout(timerId); timerId = null; } };
  const isPaused = () => isHovered || isFocused || document.hidden;
  const scheduleNext = (delay = remainingMs) => {
    clearScheduled();
    if (destroyed || quotes.length <= 1 || isPaused()) return;
    remainingMs = Math.max(500, delay);
    timerStartedAt = Date.now();
    timerId = setTimeout(() => {
      timerId = null; remainingMs = intervalMs;
      transitionToNext();
      scheduleNext(intervalMs);
    }, remainingMs);
  };
  const pauseTimer = () => {
    if (timerId !== null) {
      remainingMs = Math.max(1000, remainingMs - (Date.now() - timerStartedAt));
      clearScheduled();
    }
    hostEl.classList.add("is-paused");
  };
  const resumeTimer = () => { if (isPaused()) return; hostEl.classList.remove("is-paused"); scheduleNext(remainingMs); };
  const onMouseEnter = () => { isHovered = true; pauseTimer(); };
  const onMouseLeave = () => { isHovered = false; resumeTimer(); };
  const onFocusIn = () => { isFocused = true; pauseTimer(); };
  const onFocusOut = (e) => { if (hostEl.contains(e.relatedTarget)) return; isFocused = false; resumeTimer(); };
  const onVisibilityChange = () => { if (document.hidden) pauseTimer(); else resumeTimer(); };
  const next = () => { remainingMs = intervalMs; transitionToNext(); if (!isPaused()) scheduleNext(intervalMs); };
  const onLanguage = () => { if (!destroyed && sharedCurrent) paint(sharedCurrent); };

  hostEl.addEventListener("mouseenter", onMouseEnter);
  hostEl.addEventListener("mouseleave", onMouseLeave);
  hostEl.addEventListener("focusin", onFocusIn);
  hostEl.addEventListener("focusout", onFocusOut);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("saad:language", onLanguage);
  extraListeners.forEach(([el, ev, fn]) => el?.addEventListener(ev, fn));

  paint(sharedCurrent && quotes.some((q) => q.text === sharedCurrent.text) ? sharedCurrent : nextQuote(quotes, taste));
  scheduleNext(intervalMs);

  return {
    next,
    destroy() {
      destroyed = true; clearScheduled();
      if (fadeTimerId) clearTimeout(fadeTimerId);
      hostEl.removeEventListener("mouseenter", onMouseEnter);
      hostEl.removeEventListener("mouseleave", onMouseLeave);
      hostEl.removeEventListener("focusin", onFocusIn);
      hostEl.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("saad:language", onLanguage);
      extraListeners.forEach(([el, ev, fn]) => el?.removeEventListener(ev, fn));
      hostEl.innerHTML = "";
    }
  };
}

function pickQuotes(options) {
  return Array.isArray(options.quotes) && options.quotes.length > 0 ? options.quotes : LITERARY_QUOTES;
}
function pickInterval(options) {
  if (Number(options.intervalMs) > 0) return Number(options.intervalMs);
  const secs = parseRotationSeconds(options) ?? parseRotationSeconds({ rotationSeconds: options.rotationSeconds });
  return secs ? secs * 1000 : QUOTE_INTERVAL_MS;
}

/** الشريط النحيف تحت البنر — لبقية الصفحات (لا الرئيسية). */
export function mountQuoteBar(hostEl, options = {}) {
  if (!hostEl) return null;
  cleanupQuoteBar();
  const quotes = pickQuotes(options);
  hostEl.className = "quote-ribbon-host";
  hostEl.setAttribute("role", "region");
  hostEl.setAttribute("aria-label", "اقتباس أدبي متجدد");
  hostEl.innerHTML = `
    <div class="quote-ribbon-inner">
      <span class="quote-ribbon-icon" aria-hidden="true"><i data-lucide="quote"></i></span>
      <div class="quote-ribbon-content" id="quote-ribbon-content" aria-live="polite" aria-atomic="true">
        <div class="quote-ribbon-line">
          <span class="quote-ribbon-mark" aria-hidden="true">❝</span>
          <p class="quote-ribbon-text" id="quote-ribbon-text"></p>
          <span class="quote-ribbon-mark" aria-hidden="true">❞</span>
        </div>
        <cite class="quote-ribbon-author hidden" id="quote-ribbon-author"></cite>
      </div>
      <div class="quote-ribbon-controls">
        <span class="quote-ribbon-pause-dot" title="متوقف مؤقتاً أثناء القراءة" aria-hidden="true"></span>
        <button type="button" class="quote-ribbon-btn" id="quote-ribbon-next" aria-label="الانتقال إلى الاقتباس التالي" title="اقتباس آخر">
          <i data-lucide="refresh-cw"></i>
        </button>
      </div>
    </div>`;
  const contentEl = hostEl.querySelector("#quote-ribbon-content");
  const textEl = hostEl.querySelector("#quote-ribbon-text");
  const authorEl = hostEl.querySelector("#quote-ribbon-author");
  const paint = (item) => {
    if (!item) return;
    textEl.textContent = quoteTextFor(item);
    const author = quoteAuthorFor(item);
    authorEl.textContent = author;
    authorEl.classList.toggle("hidden", !author);
  };
  let controller = null;
  controller = createRotator(hostEl, {
    quotes, intervalMs: pickInterval(options), contentEl, paint, taste: options.taste,
    extraListeners: [[hostEl.querySelector("#quote-ribbon-next"), "click", () => controller?.next()]]
  });
  refreshIcons(hostEl);
  activeQuoteController = controller;
  return controller;
}

/** اقتباس هيرو الرئيسية: مكان الوصف المخفي، شفاف تماماً، علامتا اقتباس جانبيتان. */
export function mountHeroQuote(hostEl, options = {}) {
  if (!hostEl) return null;
  cleanupHeroQuote();
  const quotes = pickQuotes(options);
  hostEl.className = "hero-quote-host";
  hostEl.setAttribute("role", "region");
  hostEl.setAttribute("aria-label", "اقتباس أدبي متجدد");
  hostEl.innerHTML = `
    <div class="hero-quote-content" aria-live="polite" aria-atomic="true">
      <div class="hero-quote-line">
        <span class="hero-quote-mark" aria-hidden="true">❝</span>
        <p class="hero-quote-text"></p>
        <span class="hero-quote-mark" aria-hidden="true">❞</span>
      </div>
      <cite class="hero-quote-author hidden"></cite>
    </div>`;
  const contentEl = hostEl.querySelector(".hero-quote-content");
  const textEl = hostEl.querySelector(".hero-quote-text");
  const authorEl = hostEl.querySelector(".hero-quote-author");
  const paint = (item) => {
    if (!item) return;
    textEl.textContent = quoteTextFor(item);
    const author = quoteAuthorFor(item);
    authorEl.textContent = author;
    authorEl.classList.toggle("hidden", !author);
  };
  const controller = createRotator(hostEl, { quotes, intervalMs: pickInterval(options), contentEl, paint, taste: options.taste });
  activeHeroController = controller;
  return controller;
}
