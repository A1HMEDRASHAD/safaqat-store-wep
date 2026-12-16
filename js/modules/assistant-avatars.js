/* ============================================================================
 * js/modules/assistant-avatars.js
 * مولّد الأفاتار الحي المرسوم بالكامل بـ SVG داخل الكود (بدون أي صور خارجية)
 * الشخصيتان: «مي» (قارئة ومساعدة رزينة محتشمة بنظّارة) و«راوي الشاب» (راوٍ وقارئ)
 * مع حفظ اختيار المستخدم محلياً في localStorage ودعم الحالات البصرية الأربع
 * ========================================================================== */

import { escapeHtml } from "../core/ui.js";

const PERSONA_STORAGE_KEY = "safaqat_assistant_persona_v1";
let svgUidSeed = 0;

export const PERSONAS = {
  mai: {
    id: "mai",
    name: "مي",
    role: "مساعدة القراءة والكتب",
    shortGreeting: "أهلاً بك في دار صفقات كتابية! أنا مي، كيف أساعدك اليوم في اختيار كتابك القادم أو متابعة طلبك؟",
    bio: "مساعدتك الأدبية في دار صفقات كتابية — ترشدك بين الروايات والإصدارات والباكجات، وتساعدك في الوصول لاشتراكك وتطبيق «ص» بكل سلاسة.",
    states: {
      idle: { label: "متاحة لمساعدتك", icon: "sparkles" },
      welcome: { label: "ترحّب بك في الدار", icon: "smile" },
      thinking: { label: "تبحث وتفكّر لك...", icon: "loader-2" },
      typing: { label: "تكتب ردّها الآن...", icon: "pen-line" }
    }
  },
  rawi: {
    id: "rawi",
    name: "راوي الشاب",
    role: "راوي ومستشار الكتب",
    shortGreeting: "حيّاك الله في دار صفقات كتابية! أنا راوي الشاب، أخبرني عمّا تبحث عنه وسأدلك على أقرب رفّ يناسب ذوقك.",
    bio: "راوٍ وقارئ شغوف بإصدارات دار صفقات كتابية — يساعدك في استكشاف المؤلفين والعروض، والوصول السريع لتطبيق «ص» وسلتك.",
    states: {
      idle: { label: "جاهز لمساعدتك", icon: "sparkles" },
      welcome: { label: "يرحّب بك في الدار", icon: "smile" },
      thinking: { label: "يبحث ويفكّر لك...", icon: "loader-2" },
      typing: { label: "يكتب ردّه الآن...", icon: "pen-line" }
    }
  }
};

export function getSavedPersona() {
  try {
    const val = localStorage.getItem(PERSONA_STORAGE_KEY);
    return val === "rawi" ? "rawi" : "mai";
  } catch {
    return "mai";
  }
}

export function savePersona(personaId) {
  const safe = personaId === "rawi" ? "rawi" : "mai";
  try {
    localStorage.setItem(PERSONA_STORAGE_KEY, safe);
  } catch (_) {}
  return safe;
}

export function getPersonaMeta(personaId) {
  return PERSONAS[personaId === "rawi" ? "rawi" : "mai"];
}

/**
 * SVG حي بالكامل للمساعدة «مي» — شابة رزينة ومحتشمة بحجاب ناعم، نظّارة قارئة، وكتاب صغير
 */
function buildMaiSvg(u) {
  return `
    <svg class="sa-avatar-svg" viewBox="0 0 140 140" role="img" aria-label="أفاتار المساعدة مي">
      <defs>
        <radialGradient id="mai-bg-${u}" cx="50%" cy="38%" r="62%">
          <stop offset="0%" stop-color="#FFFFFF" />
          <stop offset="68%" stop-color="#FAF1EF" />
          <stop offset="100%" stop-color="#F2DDD9" />
        </radialGradient>
        <linearGradient id="mai-hijab-${u}" x1="15%" y1="10%" x2="85%" y2="95%">
          <stop offset="0%" stop-color="#D43A3A" />
          <stop offset="55%" stop-color="#B91C1C" />
          <stop offset="100%" stop-color="#8C141A" />
        </linearGradient>
        <linearGradient id="mai-shawl-${u}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFBF9" />
          <stop offset="100%" stop-color="#F0E2DE" />
        </linearGradient>
        <linearGradient id="mai-skin-${u}" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#FADEC9" />
          <stop offset="100%" stop-color="#F0C7AC" />
        </linearGradient>
        <linearGradient id="mai-book-${u}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#C62828" />
          <stop offset="100%" stop-color="#8E161C" />
        </linearGradient>
        <clipPath id="mai-clip-${u}">
          <circle cx="70" cy="70" r="64" />
        </clipPath>
      </defs>

      <!-- الهالة الخارجية الناعمة -->
      <circle class="av-halo" cx="70" cy="70" r="67" fill="none" stroke="var(--brand-500, #C62828)" stroke-width="2" stroke-dasharray="6 5" />
      <circle cx="70" cy="70" r="64" fill="url(#mai-bg-${u})" stroke="rgba(198,40,40,0.18)" stroke-width="1.6" />

      <g clip-path="url(#mai-clip-${u})">
        <!-- الجذع والعباءة المحتشمة (تتحرك مع التنفس) -->
        <g class="av-breathe">
          <!-- طبقة الرداء الخارجي الكريمي المحتشم -->
          <path d="M22 142 C24 110, 42 98, 70 98 C98 98, 116 110, 118 142 Z" fill="url(#mai-shawl-${u})" stroke="rgba(165,29,36,0.14)" stroke-width="1.2" />
          <!-- طيّة الحجاب المنسدلة بأناقة على الكتفين -->
          <path d="M35 96 C44 113, 56 120, 70 120 C84 120, 96 113, 105 96 C100 107, 89 115, 70 115 C51 115, 40 107, 35 96 Z" fill="url(#mai-hijab-${u})" opacity="0.92" />
          <path d="M40 102 C50 122, 62 128, 70 128 C78 128, 90 122, 100 102 L94 98 C86 112, 78 117, 70 117 C62 117, 54 112, 46 98 Z" fill="url(#mai-hijab-${u})" />
          <!-- خط تطريز ناعم على الياقة -->
          <path d="M56 124 Q70 131 84 124" fill="none" stroke="rgba(198,40,40,0.28)" stroke-width="1.4" stroke-linecap="round" />
        </g>

        <!-- الرأس والحجاب وتفاصيل الوجه -->
        <g class="av-head">
          <!-- الحجاب الخلفي المحيط بالرأس -->
          <path class="av-sway-accent" d="M33 74 C31 44, 46 25, 70 25 C94 25, 109 44, 107 74 C106 92, 99 105, 89 111 L51 111 C41 105, 34 92, 33 74 Z" fill="url(#mai-hijab-${u})" />
          <!-- طبقة بطانة داخلية بيضاء رقيقة تحيط بالوجه -->
          <path d="M44 63 C44 43, 55 34, 70 34 C85 34, 96 43, 96 63 C96 84, 85 97, 70 97 C55 97, 44 84, 44 63 Z" fill="#FFFDFC" opacity="0.95" />

          <!-- الوجه -->
          <path d="M47 64 C47 47, 57 38, 70 38 C83 38, 93 47, 93 64 C93 81, 83 94, 70 94 C57 94, 47 81, 47 64 Z" fill="url(#mai-skin-${u})" />

          <!-- طيّات حجاب ناعمة علوية -->
          <path d="M43 49 C54 37, 86 37, 97 49 C91 34, 82 28, 70 28 C58 28, 49 34, 43 49 Z" fill="#9E171D" opacity="0.32" />
          <path d="M46 53 C57 42, 83 42, 94 53" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.3" stroke-linecap="round" />

          <!-- حمرة وجنتين خفيفة جداً -->
          <ellipse cx="55.5" cy="74" rx="5" ry="2.7" fill="#E07A74" opacity="0.26" />
          <ellipse cx="84.5" cy="74" rx="5" ry="2.7" fill="#E07A74" opacity="0.26" />

          <!-- الحاجبان -->
          <path d="M53.5 55.5 Q59 52.8 64.5 55" fill="none" stroke="#3D2422" stroke-width="1.9" stroke-linecap="round" />
          <path d="M75.5 55 Q81 52.8 86.5 55.5" fill="none" stroke="#3D2422" stroke-width="1.9" stroke-linecap="round" />

          <!-- العيون مع الرمش الطبيعي -->
          <g class="av-blink">
            <g class="av-eyes-pupils">
              <ellipse cx="59" cy="64" rx="3.4" ry="3.7" fill="#2A1918" />
              <ellipse cx="81" cy="64" rx="3.4" ry="3.7" fill="#2A1918" />
              <circle cx="60.2" cy="62.7" r="1.15" fill="#FFFFFF" />
              <circle cx="82.2" cy="62.7" r="1.15" fill="#FFFFFF" />
            </g>
            <!-- رمش علوي ناعم -->
            <path d="M54.8 62.6 Q59 59.5 63.2 62.4" fill="none" stroke="#2A1918" stroke-width="1.4" stroke-linecap="round" />
            <path d="M76.8 62.4 Q81 59.5 85.2 62.6" fill="none" stroke="#2A1918" stroke-width="1.4" stroke-linecap="round" />
          </g>

          <!-- أنف رقيق -->
          <path d="M70 67.5 Q68.6 71.5 70.6 72.5" fill="none" stroke="#D19E82" stroke-width="1.4" stroke-linecap="round" />

          <!-- الفم (يتبدّل حسب الحالة: هادئ / ترحيبي / تفكير) -->
          <path class="av-mouth-calm" d="M63.5 79.5 Q70 84 76.5 79.5" fill="none" stroke="#8C423E" stroke-width="1.9" stroke-linecap="round" />
          <path class="av-mouth-smile" d="M62 78.5 Q70 86.5 78 78.5" fill="none" stroke="#8C423E" stroke-width="2.2" stroke-linecap="round" />
          <path class="av-mouth-think" d="M66.5 80.5 Q70 79.2 73.5 80.5" fill="none" stroke="#8C423E" stroke-width="1.9" stroke-linecap="round" />

          <!-- نظّارة القارئة الأنيقة -->
          <g class="av-glasses">
            <rect x="49.5" y="57.5" width="18" height="13.5" rx="6" fill="rgba(255,255,255,0.22)" stroke="#5C2020" stroke-width="1.8" />
            <rect x="72.5" y="57.5" width="18" height="13.5" rx="6" fill="rgba(255,255,255,0.22)" stroke="#5C2020" stroke-width="1.8" />
            <path d="M67.5 63.5 Q70 61.5 72.5 63.5" fill="none" stroke="#5C2020" stroke-width="1.7" />
            <line x1="47.2" y1="62.5" x2="49.5" y2="63" stroke="#5C2020" stroke-width="1.5" />
            <line x1="90.5" y1="63" x2="92.8" y2="62.5" stroke="#5C2020" stroke-width="1.5" />
            <!-- لمعان العدسات -->
            <line class="av-lens-glint" x1="53" y1="60.5" x2="57" y2="64.5" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" />
            <line class="av-lens-glint" x1="76" y1="60.5" x2="80" y2="64.5" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" />
          </g>
        </g>

        <!-- كتاب صغير أنيق في اليد اليسرى -->
        <g class="av-book">
          <rect x="27" y="102" width="24" height="30" rx="4" transform="rotate(-11 39 117)" fill="url(#mai-book-${u})" stroke="#FFFFFF" stroke-width="1.5" />
          <line x1="33" y1="104" x2="38" y2="128" stroke="rgba(255,255,255,0.45)" stroke-width="1.3" />
          <rect x="40" y="108" width="7" height="10" rx="1.5" transform="rotate(-11 43 113)" fill="rgba(255,255,255,0.28)" />
          <!-- فاصل قراءة ذهبي صغير -->
          <path d="M41 129 L43 135 L46 132 L48 135 L46 128 Z" fill="#F59E0B" />
        </g>

        <!-- يد التلويح الترحيبي عند الفتح أو التمرير -->
        <g class="av-wave-hand">
          <path d="M101 112 C99 104, 102 96, 106 95 C109 94, 111 97, 110 101 C112 97, 115 98, 114 103 C116 101, 118 103, 116 108 C114 114, 109 118, 104 117 Z" fill="url(#mai-skin-${u})" stroke="#D8A78B" stroke-width="1.1" />
        </g>
      </g>

      <!-- مؤشر حالة التفكير (3 نقاط ناعمة أعلى اليسار) -->
      <g class="av-think-dots">
        <circle class="av-think-dot-1" cx="22" cy="34" r="3.2" fill="#C62828" />
        <circle class="av-think-dot-2" cx="31" cy="24" r="4.2" fill="#C62828" />
        <circle class="av-think-dot-3" cx="44" cy="18" r="5" fill="#FFFFFF" stroke="#C62828" stroke-width="1.6" />
      </g>

      <!-- مؤشر حالة الكتابة (بريق قلم لطيف) -->
      <g class="av-type-sparks">
        <path d="M115 22 L117.2 27.8 L123 30 L117.2 32.2 L115 38 L112.8 32.2 L107 30 L112.8 27.8 Z" fill="#C62828" />
        <circle cx="104" cy="20" r="2.4" fill="#D97706" />
      </g>
    </svg>
  `;
}

/**
 * SVG حي بالكامل للبديل «راوي الشاب» — شاب راوٍ وقارئ بنفس الأسلوب والحيوية والحالات
 */
function buildRawiSvg(u) {
  return `
    <svg class="sa-avatar-svg" viewBox="0 0 140 140" role="img" aria-label="أفاتار المساعد راوي الشاب">
      <defs>
        <radialGradient id="rawi-bg-${u}" cx="50%" cy="38%" r="62%">
          <stop offset="0%" stop-color="#FFFFFF" />
          <stop offset="68%" stop-color="#F9F2F0" />
          <stop offset="100%" stop-color="#EFE0DC" />
        </radialGradient>
        <linearGradient id="rawi-coat-${u}" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stop-color="#362828" />
          <stop offset="100%" stop-color="#1E1616" />
        </linearGradient>
        <linearGradient id="rawi-skin-${u}" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#F5D3B8" />
          <stop offset="100%" stop-color="#E7BA9A" />
        </linearGradient>
        <linearGradient id="rawi-book-${u}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#C62828" />
          <stop offset="100%" stop-color="#8E161C" />
        </linearGradient>
        <clipPath id="rawi-clip-${u}">
          <circle cx="70" cy="70" r="64" />
        </clipPath>
      </defs>

      <!-- الهالة الخارجية الناعمة -->
      <circle class="av-halo" cx="70" cy="70" r="67" fill="none" stroke="var(--brand-500, #C62828)" stroke-width="2" stroke-dasharray="6 5" />
      <circle cx="70" cy="70" r="64" fill="url(#rawi-bg-${u})" stroke="rgba(198,40,40,0.18)" stroke-width="1.6" />

      <g clip-path="url(#rawi-clip-${u})">
        <!-- الكتفان والسترة الأدبية الأنيقة -->
        <g class="av-breathe">
          <path d="M20 142 C23 111, 41 99, 70 99 C99 99, 117 111, 120 142 Z" fill="url(#rawi-coat-${u})" />
          <!-- قميص أبيض داخلي وياقة -->
          <path d="M54 99 L70 124 L86 99 Z" fill="#FFFFFF" />
          <!-- لمسة وشاح/ياقة قرمزية خفيفة توافق هوية الدار -->
          <path d="M51 100 L64 123 L57 126 L44 104 Z" fill="#C62828" opacity="0.92" />
          <path d="M89 100 L76 123 L83 126 L96 104 Z" fill="#C62828" opacity="0.92" />
          <!-- العنق -->
          <rect x="61.5" y="88" width="17" height="16" rx="7" fill="url(#rawi-skin-${u})" />
        </g>

        <!-- الرأس والشعر وتفاصيل الوجه -->
        <g class="av-head">
          <!-- الأذنان -->
          <ellipse cx="45.5" cy="67" rx="4.2" ry="6.2" fill="#E9BE9F" />
          <ellipse cx="94.5" cy="67" rx="4.2" ry="6.2" fill="#E9BE9F" />

          <!-- الوجه -->
          <path d="M47 62 C47 44, 56 35, 70 35 C84 35, 93 44, 93 62 C93 80, 83 94, 70 94 C57 94, 47 80, 47 62 Z" fill="url(#rawi-skin-${u})" />

          <!-- الشعر الشبابي المرتّب بحركة خفيفة -->
          <g class="av-sway-accent">
            <path d="M44 61 C42 40, 52 26, 71 26 C89 26, 98 39, 96 61 C94 52, 91 45, 84 43 C75 40, 62 43, 55 46 C49 48, 46 54, 44 61 Z" fill="#261B1A" />
            <path d="M58 31 C67 27, 79 29, 86 35" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.6" stroke-linecap="round" />
          </g>

          <!-- لحية شابة خفيفة ومهذبة -->
          <path d="M51 74 C52 87, 60 94, 70 94 C80 94, 88 87, 89 74 C86 82, 80 87, 70 87 C60 87, 54 82, 51 74 Z" fill="#2D201E" opacity="0.22" />

          <!-- الحاجبان -->
          <path d="M53.5 55 Q59 52.8 64.5 54.8" fill="none" stroke="#261B1A" stroke-width="2.2" stroke-linecap="round" />
          <path d="M75.5 54.8 Q81 52.8 86.5 55" fill="none" stroke="#261B1A" stroke-width="2.2" stroke-linecap="round" />

          <!-- العيون مع الرمش الطبيعي -->
          <g class="av-blink">
            <g class="av-eyes-pupils">
              <ellipse cx="59" cy="63.5" rx="3.2" ry="3.4" fill="#231716" />
              <ellipse cx="81" cy="63.5" rx="3.2" ry="3.4" fill="#231716" />
              <circle cx="60.1" cy="62.4" r="1.1" fill="#FFFFFF" />
              <circle cx="82.1" cy="62.4" r="1.1" fill="#FFFFFF" />
            </g>
          </g>

          <!-- الأنف -->
          <path d="M70 66.5 L68.8 72 Q70 73.2 71.6 72.4" fill="none" stroke="#C89474" stroke-width="1.5" stroke-linecap="round" />

          <!-- الفم حسب الحالة -->
          <path class="av-mouth-calm" d="M63.5 79.5 Q70 83.8 76.5 79.5" fill="none" stroke="#7A3E38" stroke-width="2" stroke-linecap="round" />
          <path class="av-mouth-smile" d="M61.8 78.4 Q70 86.4 78.2 78.4" fill="none" stroke="#7A3E38" stroke-width="2.3" stroke-linecap="round" />
          <path class="av-mouth-think" d="M66.2 80.5 Q70 79.3 73.8 80.5" fill="none" stroke="#7A3E38" stroke-width="2" stroke-linecap="round" />

          <!-- نظّارة قراءة خفيفة بإطار عصري داكن -->
          <g class="av-glasses">
            <rect x="49.8" y="57.2" width="17.8" height="12.8" rx="4.8" fill="rgba(255,255,255,0.20)" stroke="#2C2020" stroke-width="1.8" />
            <rect x="72.4" y="57.2" width="17.8" height="12.8" rx="4.8" fill="rgba(255,255,255,0.20)" stroke="#2C2020" stroke-width="1.8" />
            <line x1="67.6" y1="63" x2="72.4" y2="63" stroke="#2C2020" stroke-width="1.7" />
            <line x1="47" y1="62" x2="49.8" y2="62.8" stroke="#2C2020" stroke-width="1.5" />
            <line x1="90.2" y1="62.8" x2="93" y2="62" stroke="#2C2020" stroke-width="1.5" />
            <line class="av-lens-glint" x1="53" y1="60" x2="56.8" y2="63.8" stroke="#FFFFFF" stroke-width="1.35" stroke-linecap="round" />
            <line class="av-lens-glint" x1="75.8" y1="60" x2="79.6" y2="63.8" stroke="#FFFFFF" stroke-width="1.35" stroke-linecap="round" />
          </g>
        </g>

        <!-- كتاب صغير بجلد قرمزي -->
        <g class="av-book">
          <rect x="27" y="103" width="24" height="30" rx="4" transform="rotate(-10 39 118)" fill="url(#rawi-book-${u})" stroke="#FFFFFF" stroke-width="1.5" />
          <line x1="33" y1="105" x2="38" y2="129" stroke="rgba(255,255,255,0.45)" stroke-width="1.3" />
          <rect x="40" y="109" width="7" height="10" rx="1.5" transform="rotate(-10 43 114)" fill="rgba(255,255,255,0.28)" />
        </g>

        <!-- يد التلويح الترحيبي -->
        <g class="av-wave-hand">
          <path d="M101 112 C99 104, 102 96, 106 95 C109 94, 111 97, 110 101 C112 97, 115 98, 114 103 C116 101, 118 103, 116 108 C114 114, 109 118, 104 117 Z" fill="url(#rawi-skin-${u})" stroke="#CFA080" stroke-width="1.1" />
        </g>
      </g>

      <!-- مؤشر حالة التفكير -->
      <g class="av-think-dots">
        <circle class="av-think-dot-1" cx="22" cy="34" r="3.2" fill="#C62828" />
        <circle class="av-think-dot-2" cx="31" cy="24" r="4.2" fill="#C62828" />
        <circle class="av-think-dot-3" cx="44" cy="18" r="5" fill="#FFFFFF" stroke="#C62828" stroke-width="1.6" />
      </g>

      <!-- مؤشر حالة الكتابة -->
      <g class="av-type-sparks">
        <path d="M115 22 L117.2 27.8 L123 30 L117.2 32.2 L115 38 L112.8 32.2 L107 30 L112.8 27.8 Z" fill="#C62828" />
        <circle cx="104" cy="20" r="2.4" fill="#D97706" />
      </g>
    </svg>
  `;
}

/**
 * بناء حاوية الأفاتار بالحجم والحالة المحددين مع معرّف فريد للـ gradients
 */
export function buildAvatarHtml(personaId = "mai", { size = "md", state = "idle" } = {}) {
  const safePersona = personaId === "rawi" ? "rawi" : "mai";
  const safeState = ["idle", "welcome", "thinking", "typing"].includes(state) ? state : "idle";
  const u = ++svgUidSeed;
  const svg = safePersona === "rawi" ? buildRawiSvg(u) : buildMaiSvg(u);

  return `
    <span class="sa-avatar-frame size-${escapeHtml(size)}" data-sa-avatar data-persona="${safePersona}" data-state="${safeState}">
      ${svg}
    </span>
  `;
}

/**
 * بناء مفتاح التبديل بين «مي» و«راوي الشاب»
 */
export function buildPersonaSwitchHtml(activePersona = "mai") {
  const isMai = activePersona !== "rawi";
  return `
    <div class="sa-persona-switch" role="radiogroup" aria-label="اختيار شخصية المساعد">
      <button
        type="button"
        class="sa-persona-opt ${isMai ? "active" : ""}"
        data-pick-persona="mai"
        role="radio"
        aria-checked="${isMai}"
      >
        <i data-lucide="sparkles"></i>
        <span>مي</span>
      </button>
      <button
        type="button"
        class="sa-persona-opt ${!isMai ? "active" : ""}"
        data-pick-persona="rawi"
        role="radio"
        aria-checked="${!isMai}"
      >
        <i data-lucide="feather"></i>
        <span>راوي الشاب</span>
      </button>
    </div>
  `;
}
