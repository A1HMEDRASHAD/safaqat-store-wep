/* ============================================================================
 * js/modules/quote-bar.js
 * شريط الاقتباس الأدبي النحيف تحت البنر مباشرة
 * - يتبدّل تلقائياً كل دقيقتين تماماً (120,000 مللي ثانية)
 * - يتوقف مؤقتاً عند التمرير (hover) أو التركيز (focus) أو إخفاء التبويب
 * - مصفوفة اقتباسات أدبية وقرائية قابلة للتحرير بسهولة مع نسبة القائل عند توفرها
 * ========================================================================== */

import { refreshIcons, escapeHtml } from "../core/ui.js";

export const QUOTE_INTERVAL_MS = 120000; // دقيقتان تماماً (120 ثانية)

/**
 * مصفوفة الاقتباسات القابلة للتحرير — أضف أو عدّل بحرية
 * اترك الحقل author فارغاً ("") أو null عند عدم وجود نسبة قائل
 */
export const LITERARY_QUOTES = [
  {
    text: "أَعَزُّ مَكانٍ في الدُنى سَرجُ سابِحٍ، وَخَيرُ جَليسٍ في الزَمانِ كِتابُ.",
    author: "أبو الطيب المتنبي"
  },
  {
    text: "الكتاب هو الجليس الذي لا يُطريك، والصديق الذي لا يُغريك، والرفيق الذي لا يملّك.",
    author: "الجاحظ"
  },
  {
    text: "القراءة تصنع إنساناً كاملاً، والمشورة تصنع إنساناً مستعداً، والكتابة تصنع إنساناً دقيقاً.",
    author: "فرانسيس بيكون"
  },
  {
    text: "غرفة بلا كتب كجسد بلا روح.",
    author: "شيشرون"
  },
  {
    text: "القارئ يعيش ألف حياة قبل أن يموت، أما الذي لا يقرأ فيعيش حياة واحدة.",
    author: "جورج ر. ر. مارتن"
  },
  {
    text: "الكتب هي ثروة العالم المخزونة، وأفضل إرث للأجيال والأمم.",
    author: "هنري ديفيد ثورو"
  },
  {
    text: "كل كتاب جديد نافذة هادئة تُفتح على عالم لم نكن لنراه من مكاننا.",
    author: ""
  },
  {
    text: "في كل صفحة تقلبها أثرٌ يبقى في لغتك، وذائقتك، وطريقتك في رؤية الأشياء.",
    author: ""
  }
];


/* محرك تدوير مشترك: شريط نحيف لبقية الصفحات + اقتباس هيرو الرئيسية.
   المؤشر مشترك حتى لا يقفز الاقتباس عند التنقل بين الرئيسية وبقية الصفحات. */
let sharedQuoteIdx = Math.floor(Math.random() * LITERARY_QUOTES.length);
let activeQuoteController = null;
let activeHeroController = null;

export function cleanupQuoteBar() {
  if (activeQuoteController) { activeQuoteController.destroy(); activeQuoteController = null; }
}
export function cleanupHeroQuote() {
  if (activeHeroController) { activeHeroController.destroy(); activeHeroController = null; }
}

function createRotator(hostEl, { quotes, intervalMs, contentEl, paint, extraListeners = [] }) {
  let remainingMs = intervalMs;
  let timerStartedAt = 0, timerId = null, fadeTimerId = null;
  let isHovered = false, isFocused = false, destroyed = false;
  sharedQuoteIdx = ((sharedQuoteIdx % quotes.length) + quotes.length) % quotes.length;

  const transitionToIndex = (nextIdx) => {
    if (destroyed || !contentEl) return;
    if (fadeTimerId) clearTimeout(fadeTimerId);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { sharedQuoteIdx = nextIdx; paint(sharedQuoteIdx); return; }
    contentEl.classList.add("is-fading");
    fadeTimerId = setTimeout(() => {
      if (destroyed) return;
      sharedQuoteIdx = nextIdx; paint(sharedQuoteIdx);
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
      transitionToIndex((sharedQuoteIdx + 1) % quotes.length);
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
  const next = () => { remainingMs = intervalMs; transitionToIndex((sharedQuoteIdx + 1) % quotes.length); if (!isPaused()) scheduleNext(intervalMs); };

  hostEl.addEventListener("mouseenter", onMouseEnter);
  hostEl.addEventListener("mouseleave", onMouseLeave);
  hostEl.addEventListener("focusin", onFocusIn);
  hostEl.addEventListener("focusout", onFocusOut);
  document.addEventListener("visibilitychange", onVisibilityChange);
  extraListeners.forEach(([el, ev, fn]) => el?.addEventListener(ev, fn));

  paint(sharedQuoteIdx);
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
      extraListeners.forEach(([el, ev, fn]) => el?.removeEventListener(ev, fn));
      hostEl.innerHTML = "";
    }
  };
}

function pickQuotes(options) {
  return Array.isArray(options.quotes) && options.quotes.length > 0 ? options.quotes : LITERARY_QUOTES;
}
function pickInterval(options) {
  return Number(options.intervalMs) > 0 ? Number(options.intervalMs) : QUOTE_INTERVAL_MS;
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
  const paint = (idx) => {
    const item = quotes[idx % quotes.length];
    if (!item) return;
    textEl.textContent = item.text;
    const author = String(item.author || "").trim();
    authorEl.textContent = author;
    authorEl.classList.toggle("hidden", !author);
  };
  let controller = null;
  controller = createRotator(hostEl, {
    quotes, intervalMs: pickInterval(options), contentEl, paint,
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
  const paint = (idx) => {
    const item = quotes[idx % quotes.length];
    if (!item) return;
    textEl.textContent = item.text;
    const author = String(item.author || "").trim();
    authorEl.textContent = author;
    authorEl.classList.toggle("hidden", !author);
  };
  const controller = createRotator(hostEl, { quotes, intervalMs: pickInterval(options), contentEl, paint });
  activeHeroController = controller;
  return controller;
}
