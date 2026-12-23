/* ============================================================================
 * نواة الواجهة والتفاعل الحي — دار صفقات كتابية للنشر والتوزيع
 * تحتوي على: محرك قفل الأزرار والفرقعة التفاعلية، الأيقونات الأصلية (بما فيها تيك توك)،
 * الشريط السفلي المنسحب، محرك 360° بالهالة الضوئية، النوافذ المؤكدة، وباني فواتير PDF
 * ========================================================================== */

import { safeUrl, safeCount } from "./safe.js";
import { normalizeSiteUrl } from "./links.js";
import { formatDate as i18nFormatDate, formatMoney } from "../i18n.js";
export { safeUrl, safeCount };

export function refreshIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons({ root });
  }
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * شارة التوثيق القرمزية للمؤلفين
 */
export function verifiedBadgeHtml(title = "مؤلف موثّق لدى الدار") {
  return `<span class="verified-crimson" title="${escapeHtml(title)}"><i data-lucide="badge-check"></i></span>`;
}

/* ============================================================================
 * 1. أيقونات منصات التواصل الاجتماعي الأصلية (بما فيها TikTok وX بدقة SVG)
 * ========================================================================== */

const SOCIAL_SVG_PATHS = {
  tiktok: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z"/></svg>`,
  x: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`,
  twitter: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`,
  facebook: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z"/></svg>`,
  instagram: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>`,
  youtube: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`,
  telegram: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.665 3.717l-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z"/></svg>`,
  whatsapp: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.031 2C6.51 2 2.022 6.487 2.022 12.01c0 1.763.461 3.485 1.337 5.004L2 22l5.125-1.344a9.974 9.974 0 0 0 4.906 1.285h.004c5.52 0 10.008-4.488 10.008-10.01C22.043 6.487 17.552 2 12.031 2zm5.822 14.128c-.246.693-1.43 1.326-1.976 1.404-.503.073-1.158.104-1.869-.122-.431-.138-.984-.322-1.691-.628-2.976-1.285-4.92-4.294-5.069-4.492-.149-.198-1.21-1.609-1.21-3.069 0-1.46.765-2.178 1.037-2.475.272-.297.594-.371.792-.371.198 0 .396.002.569.01.183.009.428-.07.669.512.248.594.841 2.054.916 2.203.074.148.124.321.025.519-.099.198-.149.322-.297.495-.149.173-.312.387-.446.519-.148.149-.303.31-.13.607.173.297.769 1.268 1.651 2.054 1.134 1.012 2.091 1.326 2.388 1.475.297.148.47.124.643-.075.173-.198.742-.866.94-1.163.198-.297.396-.248.668-.148.272.099 1.732.817 2.029.965.297.149.495.223.569.347.074.123.074.717-.172 1.41z"/></svg>`,
  snapchat: `<svg class="social-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.206 2.004c-2.852.04-5.17 1.988-5.598 4.863-.157 1.055-.083 2.132-.045 3.194-.283.14-.621.216-.938.123-.49-.143-.887-.527-1.425-.45-.68.098-1.186.678-1.123 1.345.063.658.68 1.045 1.258 1.27.49.191 1.025.316 1.454.614-.33.89-.988 1.622-1.716 2.216-.698.57-1.54.996-2.43 1.174-.415.083-.723.465-.63.89.088.399.455.667.848.74.888.167 1.766.382 2.587.752.164.513.285 1.073.71 1.434.487.412 1.168.382 1.771.298.815-.113 1.635-.25 2.456-.142.845.111 1.576.645 2.389.86.889.235 1.84.104 2.662-.293.643-.31 1.236-.723 1.966-.785.816-.07 1.625.134 2.441.211.611.057 1.277-.02 1.71-.486.35-.377.456-.906.607-1.384.825-.362 1.7-.578 2.585-.748.431-.082.811-.392.853-.836.042-.438-.298-.809-.715-.892-.927-.184-1.797-.638-2.509-1.24-.695-.588-1.32-1.307-1.637-2.168.458-.309 1.02-.436 1.525-.646.582-.242 1.177-.665 1.186-1.345.01-.667-.527-1.21-1.187-1.278-.517-.053-.908.316-1.377.452-.317.092-.654.017-.937-.124.038-1.063.111-2.14-.046-3.196-.424-2.839-2.704-4.78-5.542-4.863-.095-.003-.19-.004-.285-.002z"/></svg>`
};

export function socialIconHtml(platformKey) {
  const k = String(platformKey || "").toLowerCase().trim();
  if (SOCIAL_SVG_PATHS[k]) return SOCIAL_SVG_PATHS[k];
  return `<i data-lucide="globe"></i>`;
}

export function getSocialMeta(platformKey) {
  const map = {
    facebook: "فيسبوك",
    instagram: "إنستغرام",
    x: "إكس (X)",
    twitter: "إكس (X)",
    tiktok: "تيك توك",
    youtube: "يوتيوب",
    telegram: "تيليجرام",
    whatsapp: "واتساب",
    snapchat: "سناب شات"
  };
  const k = String(platformKey || "").toLowerCase().trim();
  return {
    label: map[k] || platformKey || "رابط",
    iconHtml: socialIconHtml(k)
  };
}

/* ============================================================================
 * 2. محرك التفاعل الحي ومنع النقر المزدوج (Burst + Spinner + Done Morph)
 * ========================================================================== */

/**
 * فرقعة ضوئية حية وخفيفة من مركز العنصر لتأكيد تنفيذ الإجراء بصرياً
 */
export function triggerActionBurst(targetEl, color = null) {
  if (!targetEl || typeof targetEl.getBoundingClientRect !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const rect = targetEl.getBoundingClientRect();
  if (!rect.width && !rect.height) return;

  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  const layer = document.createElement("div");
  layer.className = "action-burst-layer";
  layer.style.left = `${cx}px`;
  layer.style.top = `${cy}px`;
  if (color) layer.style.setProperty("--burst-color", color);

  const ring = document.createElement("span");
  ring.className = "action-burst-ring";
  layer.appendChild(ring);

  const sparkCount = 8;
  for (let i = 0; i < sparkCount; i++) {
    const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() * 0.25 - 0.125);
    const dist = 24 + Math.random() * 14;
    const spark = document.createElement("span");
    spark.className = "action-burst-spark";
    spark.style.setProperty("--tx", `${Math.cos(angle) * dist}px`);
    spark.style.setProperty("--ty", `${Math.sin(angle) * dist}px`);
    layer.appendChild(spark);
  }

  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 680);
}

/**
 * قفل ذكي موحد لكل زر إجرائي في الموقع:
 * يمنع النقر المزدوج، يعرض مؤشر تنفيذ حي، ثم يحوّل الزر مؤقتاً لحالة «تم» مع فرقعة ضوئية
 */
export async function runButtonAction(btn, actionFn, options = {}) {
  if (!btn || btn.dataset.busy === "1") return undefined;

  const {
    loadingText = "",
    doneText = "",
    doneIcon = "check",
    doneDuration = 1050,
    burst = true,
    burstColor = null,
    iconOnly = false,
    restoreAfter = true
  } = options;

  btn.dataset.busy = "1";
  const originalHtml = btn.innerHTML;
  const originalDisabled = btn.disabled;

  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  btn.classList.add("is-loading");
  btn.innerHTML = iconOnly
    ? `<span class="btn-spinner" aria-hidden="true"></span>`
    : `<span class="btn-spinner" aria-hidden="true"></span>${loadingText ? `<span>${escapeHtml(loadingText)}</span>` : ""}`;

  try {
    const result = await actionFn();

    if (result === false || (result && result.cancelled) || (result && result.requiresLogin)) {
      if (btn.isConnected) {
        btn.classList.remove("is-loading");
        btn.removeAttribute("aria-busy");
        btn.innerHTML = originalHtml;
        btn.disabled = originalDisabled;
        delete btn.dataset.busy;
        refreshIcons(btn);
      }
      return result;
    }

    /* لا اهتزاز في الموقع كله: ممنوع navigator.vibrate نهائياً */

    if (btn.isConnected) {
      btn.classList.remove("is-loading");
      btn.removeAttribute("aria-busy");
      btn.classList.add("is-done");
      btn.innerHTML = iconOnly
        ? `<i data-lucide="${escapeHtml(doneIcon)}"></i>`
        : `<i data-lucide="${escapeHtml(doneIcon)}"></i>${doneText ? `<span>${escapeHtml(doneText)}</span>` : ""}`;
      refreshIcons(btn);

      if (burst) {
        triggerActionBurst(btn, burstColor || "#16A34A");
      }

      if (restoreAfter) {
        setTimeout(() => {
          if (!btn.isConnected) return;
          btn.classList.remove("is-done");
          btn.removeAttribute("aria-busy");
          btn.innerHTML = originalHtml;
          btn.disabled = originalDisabled;
          delete btn.dataset.busy;
          refreshIcons(btn);
        }, doneDuration);
      } else {
        setTimeout(() => {
          if (!btn.isConnected) return;
          btn.classList.remove("is-done");
          btn.removeAttribute("aria-busy");
          btn.disabled = originalDisabled;
          delete btn.dataset.busy;
        }, doneDuration);
      }
    }

    return result;
  } catch (err) {
    if (btn.isConnected) {
      btn.classList.remove("is-loading", "is-done");
      btn.removeAttribute("aria-busy");
      btn.innerHTML = originalHtml;
      btn.disabled = originalDisabled;
      delete btn.dataset.busy;
      refreshIcons(btn);
    }
    throw err;
  }
}

/* ============================================================================
 * 3. الشريط السفلي العائم المتكيّف مع التظليل المنسحب السلس
 * ========================================================================== */

let currentDockMode = "main";

export function renderMorphingDock(items, { activeId = null, mode = "main" } = {}) {
  currentDockMode = mode;
  const wrap = document.getElementById("dock-items-wrap");
  const indicator = document.getElementById("dock-pill-indicator");
  if (!wrap || !indicator) return;

  wrap.innerHTML = items.map((item, idx) => `
    <button
      type="button"
      class="dock-icon-btn ${item.id === activeId ? "active" : ""} ${item.variant ? `ctx-${escapeHtml(item.variant)}` : ""} ${item.className ? escapeHtml(item.className) : ""}"
      data-dock-idx="${idx}"
      aria-label="${escapeHtml(item.label || "")}"
      title="${escapeHtml(item.label || "")}"
    >
      ${item.avatarHtml ? item.avatarHtml : `<i data-lucide="${escapeHtml(item.icon)}"></i>`}
      ${item.showText && item.label ? `<span>${escapeHtml(item.label)}</span>` : ""}
    </button>
  `).join("");

  refreshIcons(wrap);

  wrap.querySelectorAll(".dock-icon-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = items[Number(btn.getAttribute("data-dock-idx"))];
      if (!chosen) return;
      if (mode === "main" && !chosen.noActive) {
        wrap.querySelectorAll(".dock-icon-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        moveDockIndicatorTo(btn);
      }
      if (typeof chosen.onClick === "function") chosen.onClick(btn);
    });
  });

  requestAnimationFrame(() => {
    const activeBtn = wrap.querySelector(".dock-icon-btn.active");
    if (activeBtn && mode === "main" && getComputedStyle(indicator).opacity !== "0") {
      moveDockIndicatorTo(activeBtn);
    } else {
      indicator.classList.remove("visible");
    }
  });
}

export function moveDockIndicatorTo(btnEl) {
  const indicator = document.getElementById("dock-pill-indicator");
  const dock = document.getElementById("store-dock");
  if (!indicator || !dock || !btnEl) return;
  if (getComputedStyle(indicator).opacity === "0") return;
  const dockRect = dock.getBoundingClientRect();
  const btnRect = btnEl.getBoundingClientRect();
  indicator.style.width = `${btnRect.width}px`;
  indicator.style.transform = `translateX(${btnRect.left - dockRect.left}px)`;
  indicator.classList.add("visible");
}

if (typeof window !== "undefined") window.addEventListener("resize", () => {
  if (currentDockMode === "main") {
    const activeBtn = document.querySelector("#dock-items-wrap .dock-icon-btn.active");
    if (activeBtn) moveDockIndicatorTo(activeBtn);
  }
});

/* ============================================================================
 * 4. محرك الكتاب ثلاثي الأبعاد 360° مع الهالة الضوئية المتحركة
 * ========================================================================== */

export function build3DBookHtml(book, { compact = false, showHint = true } = {}) {
  const title = escapeHtml(book.title || "");
  const author = escapeHtml(book.authorName || "");
  const backCover = safeUrl(book.backCoverUrl);
  const cover = safeUrl(book.coverUrl);
  const backHtml = backCover
    ? `<img src="${escapeHtml(backCover)}" alt="الغلاف الخلفي لـ ${title}" />`
    : `
      <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
        <i data-lucide="book-open" style="width:28px;height:28px;opacity:0.9;"></i>
        <strong style="font-size:0.92rem;line-height:1.4;">${title}</strong>
        <small style="opacity:0.85;font-size:0.75rem;">${author}</small>
        <p style="font-size:0.7rem;opacity:0.82;line-height:1.5;margin-top:4px;">
          ${escapeHtml((book.description || "إصدار دار صفقات كتابية").slice(0, 95))}
        </p>
      </div>
    `;

  return `
    <div class="book-3d-stage" data-3d-stage data-physics data-physics-depth="16" data-physics-drift="7" data-physics-tilt="5">
      <div class="book-3d-aura" aria-hidden="true"></div>
      <div class="book-3d-orbit" aria-hidden="true"></div>
      <div class="book-3d-float">
        <div class="book-3d-object ${compact ? "compact" : ""}" data-3d-book>
          <div class="book-3d-face book-3d-front">
            ${cover
              ? `<img src="${escapeHtml(cover)}" alt="${title}" />`
              : `<div class="book-cover-placeholder"><i data-lucide="book-open"></i></div>`
            }
          </div>
          <div class="book-3d-face book-3d-back">${backHtml}</div>
          <div class="book-3d-spine">${title}</div>
          <div class="book-3d-pages"></div>
        </div>
      </div>
      <div class="book-3d-shadow"></div>
      ${showHint ? `
        <div class="book-3d-hint">
          <i data-lucide="move-3d" class="icon-pulse" style="width:14px;height:14px;color:var(--brand-500);"></i>
          <span>اسحب الكتاب ولفّه 360°</span>
        </div>
      ` : ""}
    </div>
  `;
}

export function bind3DBookInteractions(root) {
  root.querySelectorAll("[data-3d-book]").forEach((el) => {
    if (el.dataset.bound3d === "1") return;
    el.dataset.bound3d = "1";

    let rotY = -20;
    let rotX = 6;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let autoSpin = true;
    let resumeTimer = null;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let rafId = null;
    let visible = true;

    const applyTransform = () => {
      el.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
    };

    const tick = () => {
      rafId = null;
      if (!document.body.contains(el)) {
        if (resumeTimer) clearTimeout(resumeTimer);
        return;
      }
      if (reducedMotion || !visible || document.hidden || !autoSpin || dragging) return;
      rotY = (rotY + 0.35) % 360;
      applyTransform();
      rafId = requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (!rafId && !reducedMotion && visible && !document.hidden && autoSpin && !dragging) {
        rafId = requestAnimationFrame(tick);
      }
    };

    applyTransform();
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
        if (visible) ensureLoop();
      }, { threshold: 0.05 }).observe(el);
    }
    ensureLoop();

    const onDown = (e) => {
      if (resumeTimer) {
        clearTimeout(resumeTimer);
        resumeTimer = null;
      }
      dragging = true;
      autoSpin = false;
      el.classList.add("dragging");
      startX = e.clientX;
      startY = e.clientY;
      el.setPointerCapture?.(e.pointerId);
    };

    const onMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      startX = e.clientX;
      startY = e.clientY;
      rotY += dx * 0.72;
      rotX = Math.max(-35, Math.min(35, rotX - dy * 0.45));
      applyTransform();
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove("dragging");
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        if (!dragging) {
          autoSpin = true;
          ensureLoop();
        }
      }, 4000);
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
  });
}

/* ============================================================================
 * 5. مكعب أيقونة تطبيق SAAD 360°
 * ========================================================================== */

export function build3DAppCubeHtml(iconUrl, appName = "SAAD") {
  const safeIcon = safeUrl(iconUrl);
  const faceInner = safeIcon
    ? `<img src="${escapeHtml(safeIcon)}" alt="تطبيق ${escapeHtml(appName)}" />`
    : `<span>${escapeHtml(appName.slice(0, 2))}</span>`;

  return `
    <div class="app-3d-stage" data-physics data-physics-depth="14" data-physics-drift="6" data-physics-tilt="5">
      <div class="book-3d-aura" style="width:185px;height:185px;" aria-hidden="true"></div>
      <div class="book-3d-float">
        <div class="app-3d-cube" data-3d-app-cube>
          <div class="app-3d-face f-front">${faceInner}</div>
          <div class="app-3d-face f-back">${faceInner}</div>
          <div class="app-3d-face f-right">${faceInner}</div>
          <div class="app-3d-face f-left">${faceInner}</div>
          <div class="app-3d-face f-top">${faceInner}</div>
          <div class="app-3d-face f-bottom">${faceInner}</div>
        </div>
      </div>
      <div class="book-3d-shadow" style="width:96px;margin-top:26px;"></div>
    </div>
  `;
}

export function bind3DAppCubeInteractions(root) {
  root.querySelectorAll("[data-3d-app-cube]").forEach((cube) => {
    if (cube.dataset.boundCube === "1") return;
    cube.dataset.boundCube = "1";

    let rotX = 12;
    let rotY = 24;
    let dragging = false;
    let sx = 0;
    let sy = 0;
    let resumeTimer = null;

    cube.addEventListener("pointerdown", (e) => {
      if (resumeTimer) {
        clearTimeout(resumeTimer);
        resumeTimer = null;
      }
      dragging = true;
      cube.classList.add("dragging");
      sx = e.clientX;
      sy = e.clientY;
      cube.setPointerCapture?.(e.pointerId);
    });

    cube.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      rotY += (e.clientX - sx) * 0.85;
      rotX -= (e.clientY - sy) * 0.65;
      sx = e.clientX;
      sy = e.clientY;
      cube.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
    });

    const stop = () => {
      if (!dragging) return;
      dragging = false;
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        if (!dragging && cube.isConnected) {
          cube.style.transform = "";
          cube.classList.remove("dragging");
        }
      }, 3000);
    };

    cube.addEventListener("pointerup", stop);
    cube.addEventListener("pointercancel", stop);
  });
}

/* ============================================================================
 * 6. الحفظ التلقائي المؤقت للنماذج (Draft Auto-Save)
 * ========================================================================== */

export function bindFormDraft(draftKey, rootEl) {
  if (!draftKey || !rootEl) return;
  const key = `safaqat_web_draft_${draftKey}`;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (saved && typeof saved === "object") {
      for (const [id, val] of Object.entries(saved)) {
        const el = rootEl.querySelector(`#${CSS.escape(id)}`);
        if (!el || el.type === "file" || el.readOnly) continue;
        if (el.type === "checkbox") el.checked = Boolean(val);
        else el.value = val;
      }
    }
  } catch (_) {}

  const save = () => {
    const data = {};
    rootEl.querySelectorAll("input[id], textarea[id], select[id]").forEach((el) => {
      if (el.type === "file" || el.readOnly) return;
      data[el.id] = el.type === "checkbox" ? el.checked : el.value;
    });
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (_) {}
  };
  rootEl.addEventListener("input", save);
  rootEl.addEventListener("change", save);
}

export function clearFormDraft(draftKey) {
  if (!draftKey) return;
  try { localStorage.removeItem(`safaqat_web_draft_${draftKey}`); } catch (_) {}
}

/* ============================================================================
 * 7. النوافذ الزجاجية، التأكيد الآمن، والإشعارات الحية
 * ========================================================================== */

export function syncBodyScrollLock() {
  const anyOpen = ["modal-backdrop", "confirm-backdrop"].some((id) => {
    const el = document.getElementById(id);
    return el && !el.classList.contains("hidden");
  });
  document.body.classList.toggle("modal-open", anyOpen);
}

export function showToast(message, type = "info", duration = 3500) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  // الحد الأقصى 4 إشعارات ظاهرة في نفس الوقت للحفاظ على نظافة الشاشة
  while (container.children.length >= 4) {
    container.firstElementChild?.remove();
  }

  const normalizedType = type === "error" ? "danger" : (type === "default" ? "info" : type);
  const iconMap = {
    success: "check-circle-2",
    danger: "alert-octagon",
    warning: "alert-triangle",
    info: "info"
  };

  const toast = document.createElement("div");
  toast.className = `toast-item ${normalizedType}`;
  toast.style.setProperty("--toast-duration", `${duration}ms`);
  toast.innerHTML = `<i data-lucide="${iconMap[normalizedType] || "info"}"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  refreshIcons(toast);

  setTimeout(() => {
    toast.classList.add("closing");
    setTimeout(() => toast.remove(), 260);
  }, duration);
}

export function openModal({ title, icon = "sparkles", bodyHtml = "", footerHtml = "", size = "md" }) {
  const backdrop = document.getElementById("modal-backdrop");
  const dialog = document.getElementById("modal-dialog");
  if (!backdrop || !dialog) return;

  dialog.classList.toggle("modal-lg", size === "lg");
  const titleEl = document.getElementById("modal-title");
  if (titleEl) titleEl.textContent = title || "";

  // إعادة إنشاء عنصر الأيقونة لضمان تحديث أيقونة Lucide في كل مرة تُفتح فيها النافذة
  const titleGroup = dialog.querySelector(".modal-title-group");
  const oldIcon = document.getElementById("modal-icon");
  if (titleGroup && oldIcon) {
    const freshIcon = document.createElement("i");
    freshIcon.id = "modal-icon";
    freshIcon.setAttribute("data-lucide", icon);
    oldIcon.replaceWith(freshIcon);
  }

  document.getElementById("modal-body").innerHTML = bodyHtml;
  const footer = document.getElementById("modal-footer");
  footer.innerHTML = footerHtml;
  footer.classList.toggle("hidden", !footerHtml);

  backdrop.classList.remove("hidden");
  syncBodyScrollLock();
  refreshIcons(dialog);
}

export function closeModal() {
  const backdrop = document.getElementById("modal-backdrop");
  if (!backdrop) return;
  backdrop.classList.add("hidden");
  document.getElementById("modal-body").innerHTML = "";
  document.getElementById("modal-footer").innerHTML = "";
  syncBodyScrollLock();
}

let activeConfirmResolver = null;

export function confirmAction({
  title = "تأكيد الإجراء",
  message = "هل أنت متأكد من المتابعة؟",
  confirmText = "نعم، تأكيد",
  cancelText = "تراجع",
  danger = false,
  icon = null
} = {}) {
  // إغلاق أي نافذة تأكيد سابقة عالقة بأمان
  if (typeof activeConfirmResolver === "function") {
    activeConfirmResolver(false);
    activeConfirmResolver = null;
  }

  return new Promise((resolve) => {
    const backdrop = document.getElementById("confirm-backdrop");
    const iconWrap = document.getElementById("confirm-icon-wrap");
    const btnAccept = document.getElementById("btn-confirm-accept");
    const btnCancel = document.getElementById("btn-confirm-cancel");
    if (!backdrop || !btnAccept || !btnCancel) return resolve(true);

    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-message").textContent = message;

    btnAccept.className = danger ? "btn btn-danger" : "btn btn-primary";
    btnAccept.innerHTML = `<i data-lucide="${danger ? "trash-2" : "check"}"></i><span>${escapeHtml(confirmText)}</span>`;
    btnCancel.className = "btn btn-ghost";
    btnCancel.innerHTML = `<i data-lucide="x"></i><span>${escapeHtml(cancelText)}</span>`;

    iconWrap.classList.toggle("danger", danger);
    const chosenIcon = icon || (danger ? "alert-triangle" : "shield-question");
    iconWrap.innerHTML = `<i id="confirm-icon" data-lucide="${escapeHtml(chosenIcon)}"></i>`;

    backdrop.classList.remove("hidden");
    syncBodyScrollLock();
    refreshIcons(backdrop);

    const onKeyDown = (e) => {
      if (e.key === "Escape") done(false);
    };

    const onBackdropClick = (e) => {
      if (e.target === backdrop) done(false);
    };

    const done = (value) => {
      if (activeConfirmResolver !== done) return;
      activeConfirmResolver = null;
      backdrop.classList.add("hidden");
      btnAccept.onclick = null;
      btnCancel.onclick = null;
      backdrop.removeEventListener("click", onBackdropClick);
      document.removeEventListener("keydown", onKeyDown);
      syncBodyScrollLock();
      resolve(value);
    };

    activeConfirmResolver = done;
    btnAccept.onclick = () => done(true);
    btnCancel.onclick = () => done(false);
    backdrop.addEventListener("click", onBackdropClick);
    document.addEventListener("keydown", onKeyDown);
  });
}

/* ============================================================================
 * 8. أدوات التنسيق، الفواتير الرسمية PDF (بانر أحمر ونصوص بيضاء)، وSEO
 * ========================================================================== */

export function generateLongInvoiceCode(prefix = "SFQ") {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(10000000 + Math.random() * 90000000);
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function formatCurrency(amount, currency = "ج.م") {
  return formatMoney(amount, currency);
}

export function formatDateArabic(ts) {
  if (!ts) return "—";
  const d = typeof ts?.toDate === "function" ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return i18nFormatDate(d);
}

export function normalizeWhatsAppNumber(raw) {
  let digits = String(raw || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("05") && digits.length === 10) digits = "966" + digits.slice(1);
  else if (digits.startsWith("01") && digits.length === 11) digits = "20" + digits.slice(1);
  else if (digits.startsWith("07") && digits.length === 10) digits = "967" + digits.slice(1);
  return digits;
}

/* أيقونات SVG مدمجة داخل قوالب الطباعة PDF لضمان ظهورها دائماً بدقة عالية */
const PDF_ICONS = {
  user: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  phone: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  mail: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`,
  pin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  receipt: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/></svg>`,
  calendar: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg>`,
  shield: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>`,
  creditCard: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>`,
  truck: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18h-5"/><path d="M15 8h4l3 5v4a1 1 0 0 1-1 1h-2"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>`,
  clock: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  hash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/></svg>`,
  tag: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></svg>`,
  globe: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`,
  stamp: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M5 22h14"/><path d="M19 22v-4a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v4"/><path d="M12 15V9"/><path d="M9 9h6a2 2 0 0 0 0-4h-1a2 2 0 0 1-2-2 2 2 0 0 0-2 2H9a2 2 0 0 0 0 4Z"/></svg>`
};


/* الختم الإلكتروني المعتمد من أحمد (2026-12-23) + حماية ضد التزوير:
 * يُطبع أسفل كل فاتورة تُصدَّر من أي مكان، وبدونه لا تُعتمد. رمز التحقق
 * مشتق بنفس بروتوكول الجسر (رقم|إجمالي|بريد|تاريخ إصدار) فأي تعديل يكشفه،
 * والعلامة المائية الشفافة متداخلة مع جسم الفاتورة. */
export const INVOICE_STAMP_URL = "https://api.safaqatkitabiya.com/email/safaqat-stamp.jpg";
export function invoiceVerifyCode(number, total, email, issuedAt) {
  let vh = 2166136261;
  for (const ch of `${number}|${total}|${email}|${issuedAt}`) {
    vh ^= ch.codePointAt(0); vh = Math.imul(vh, 16777619) >>> 0;
  }
  const v = vh.toString(16).toUpperCase().padStart(8, "0");
  return `${v.slice(0, 4)}-${v.slice(4)}`;
}
export function invoiceStampBlock(number, total, email, issuedAt) {
  return `<div style="min-width:210px;text-align:center;padding:4px 6px;">
    <img src="${INVOICE_STAMP_URL}" alt="ختم دار صفقات كتابية — معتمد إلكترونيًا" style="width:210px;max-width:100%;height:auto;display:block;margin:0 auto;opacity:0.94;transform:rotate(-4deg);" />
    <div style="font-size:10.5px;color:#C8102E;font-weight:700;margin-top:2px;">رمز التحقق: <span dir="ltr">${invoiceVerifyCode(number, total, email, issuedAt)}</span></div>
  </div>`;
}
export function invoiceWatermark() {
  return `<img src="${INVOICE_STAMP_URL}" alt="" aria-hidden="true" style="position:absolute;top:50%;left:50%;width:78%;max-width:560px;height:auto;transform:translate(-50%,-50%) rotate(-15deg);opacity:0.07;pointer-events:none;z-index:0;" />`;
}

function safeHexColor(val, fallback) {
  const s = String(val || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return fallback;
}

/**
 * قالب الفاتورة المؤسسي الموحد (PDF) — تصميم Gemini 2026-12-20:
 * بانر زجاجي شفاف بإطار أحمر أنيق يُظهر الشعار الأحمر (لا أحمر مصمت)،
 * بطاقات وجدول وملخص بإطارات حمراء خفيفة، أيقونات SVG، A4 وجوال.
 */
export function buildOfficialPdfTemplate({
  siteName = "دار صفقات كتابية للنشر والتوزيع",
  docSubtitle = "فاتورة عميل رسمية معتمدة",
  logoUrl = "",
  brandColor = "#C4324B",
  brandDark = "#A3243A",
  invoiceCode = "",
  issueDate = "—",
  statusLabel = "",
  recipientRows = [],
  metaRows = [],
  tableHeaders = [],
  tableRows = [],
  subtotalText = "",
  discountLabel = "",
  discountText = "",
  shippingText = "",
  serviceLabel = "",
  serviceText = "",
  totalText = "",
  mapsUrl = "",
  footerNote = "",
  verifyTotal = "",
  verifyEmail = "",
  verifyIssuedAt = ""
}) {
  const rawPrimary = safeHexColor(brandColor, "#C4324B");
  const rawDark = safeHexColor(brandDark, "#A3243A");
  const safeBrand = (rawPrimary.toUpperCase() === "#C62828" || rawPrimary.toUpperCase() === "#9E1B32") ? "#C4324B" : rawPrimary;
  const safeDark = (rawDark.toUpperCase() === "#A51D24" || rawDark.toUpperCase() === "#991B1B" || rawDark.toUpperCase() === "#7E1428") ? "#A3243A" : rawDark;
  const safeLogoUrl = safeUrl(logoUrl);
  const safeMapsUrl = safeUrl(mapsUrl);
  const renderInfoRow = (row) => {
    const svg = PDF_ICONS[row.icon] || PDF_ICONS.receipt;
    return `
      <div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:7px;font-size:12.5px;line-height:1.6;">
        <span style="color:#C8102E;display:inline-flex;margin-top:3px;flex-shrink:0;">${svg}</span>
        <div>
          <span style="color:#5E4A4F;">${escapeHtml(row.label)}: </span>
          <strong style="color:${row.accent ? safeBrand : "#211417"};" ${row.ltr ? 'dir="ltr"' : ""}>${escapeHtml(row.value || "—")}</strong>
        </div>
      </div>
    `;
  };

  return `
    <div dir="rtl" class="sfq-invoice" style="position:relative;max-width:794px;margin:0 auto;background:#FFFFFF;border:1.5px solid rgba(200,16,46,0.45);border-radius:14px;overflow:hidden;font-family:'IBM Plex Sans Arabic',sans-serif;color:#18181B;letter-spacing:0;font-variant-numeric:tabular-nums;">
      ${invoiceWatermark()}
      <!-- بانر زجاجي شفاف بإطار أحمر: الشعار الأحمر ظاهر بوضوح -->
      <div class="sfq-invoice-banner" style="margin:14px 14px 0;background:linear-gradient(135deg,rgba(255,255,255,0.72),rgba(254,242,244,0.88));backdrop-filter:blur(18px) saturate(165%);-webkit-backdrop-filter:blur(18px) saturate(165%);border:1.5px solid rgba(200,16,46,0.55);border-radius:14px;box-shadow:0 10px 30px rgba(200,16,46,0.10),inset 0 1px 0 rgba(255,255,255,0.9);color:#18181B;padding:18px 22px;min-height:104px;box-sizing:border-box;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:14px;min-width:0;">
          ${safeLogoUrl ? `<img src="${escapeHtml(safeLogoUrl)}" alt="${escapeHtml(siteName)}" style="height:46px;width:auto;max-width:152px;object-fit:contain;display:block;" />` : ""}
          <div>
            <h1 style="font-size:20px;font-weight:800;margin:0;color:#990D24;line-height:1.35;">${escapeHtml(siteName)}</h1>
            <div style="font-size:12.5px;color:#4B5563;margin-top:3px;display:flex;align-items:center;gap:6px;"><span style="color:#C8102E;display:inline-flex;">${PDF_ICONS.receipt}</span>${escapeHtml(docSubtitle)}</div>
          </div>
        </div>
        <div style="text-align:left;background:rgba(255,255,255,0.88);border:1px solid rgba(200,16,46,0.45);border-radius:12px;padding:10px 14px;min-width:185px;">
          <div style="font-size:11px;color:#6B7280;display:flex;align-items:center;gap:5px;"><span style="color:#C8102E;display:inline-flex;">${PDF_ICONS.hash}</span>رقم الفاتورة المرجعي</div>
          <div style="font-size:15px;font-weight:800;color:#990D24;margin:2px 0;" dir="ltr">${escapeHtml(invoiceCode)}</div>
          <div style="font-size:11.5px;color:#4B5563;display:flex;align-items:center;gap:5px;"><span style="color:#C8102E;display:inline-flex;">${PDF_ICONS.calendar}</span>${escapeHtml(issueDate)}</div>
        </div>
      </div>

      <!-- جسم الفاتورة المنظّم -->
      <div class="sfq-invoice-body" style="padding:20px 28px 28px;">
        <!-- بطاقتان متقابلتان: بيانات العميل + بيانات الوثيقة -->
        <div class="sfq-invoice-parties" style="display:grid;grid-template-columns:1.2fr 0.85fr;gap:14px;margin-bottom:20px;">
          <div style="background:rgba(255,255,255,0.88);border:1px solid rgba(200,16,46,0.32);border-radius:12px;box-shadow:0 4px 16px rgba(200,16,46,0.05);padding:14px 16px;">
            <div style="font-size:13.5px;font-weight:800;color:#C8102E;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid rgba(200,16,46,0.25);">بيانات العميل</div>
            ${recipientRows.map(renderInfoRow).join("")}
            ${safeMapsUrl ? `
              <div style="margin-top:8px;padding-top:7px;border-top:1px dashed #E5D9D5;font-size:12px;">
                <a href="${escapeHtml(safeMapsUrl)}" style="color:#C8102E;font-weight:700;text-decoration:underline;display:inline-flex;align-items:center;gap:6px;">
                  <span>${PDF_ICONS.pin}</span>
                  <span>فتح موقع التوصيل على خرائط جوجل</span>
                </a>
              </div>
            ` : ""}
          </div>

          <div style="background:rgba(255,255,255,0.88);border:1px solid rgba(200,16,46,0.32);border-radius:12px;box-shadow:0 4px 16px rgba(200,16,46,0.05);padding:14px 16px;">
            <div style="font-size:13.5px;font-weight:800;color:#C8102E;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid rgba(200,16,46,0.25);">تفاصيل الوثيقة</div>
            ${statusLabel ? `
              <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#FEF2F4;border:1px solid rgba(200,16,46,0.35);color:#C8102E;font-size:11.5px;font-weight:700;margin-bottom:10px;">
                ${escapeHtml(statusLabel)}
              </div>
            ` : ""}
            ${metaRows.map(renderInfoRow).join("")}
          </div>
        </div>

        <!-- جدول البنود التفصيلي -->
        <table class="sfq-invoice-table" style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:20px;border:1px solid rgba(200,16,46,0.35);border-radius:12px;overflow:hidden;">
          <thead>
            <tr style="background:#FEF2F4;border-bottom:2px solid rgba(200,16,46,0.65);">
              ${tableHeaders.map((h) => `
                <th style="padding:11px 12px;text-align:${h.align === "center" ? "center" : h.align === "left" ? "left" : "right"};font-weight:800;color:#990D24;font-size:11.5px;">${escapeHtml(h.label)}</th>
              `).join("")}
            </tr>
          </thead>
          <tbody>
            ${tableRows.map((cols, idx) => `
              <tr style="background:${idx % 2 === 0 ? "#FFFFFF" : "#FAF8F8"};border-bottom:1px solid rgba(200,16,46,0.14);min-height:48px;">
                ${cols.map((cell) => `
                  <td style="padding:10px 12px;text-align:${cell.align === "center" ? "center" : cell.align === "left" ? "left" : "right"};${cell.bold ? "font-weight:700;" : ""}" ${cell.ltr ? 'dir="ltr"' : ""}>${escapeHtml(cell.value)}</td>
                `).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>

        <!-- ملخص الحساب -->
        <div style="display:flex;justify-content:flex-end;margin-bottom:20px;">
          <div style="width:310px;background:rgba(255,255,255,0.88);border:1px solid rgba(200,16,46,0.32);border-radius:12px;box-shadow:0 4px 16px rgba(200,16,46,0.05);padding:14px 16px;font-size:13px;line-height:1.9;">
            ${subtotalText ? `
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#5E4A4F;">المجموع الفرعي:</span>
                <strong>${escapeHtml(subtotalText)}</strong>
              </div>
            ` : ""}
            ${shippingText ? `
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#4B5563;display:inline-flex;align-items:center;gap:5px;"><span style="color:#C8102E;display:inline-flex;">${PDF_ICONS.truck}</span>الشحن:</span>
                <strong>${escapeHtml(shippingText)}</strong>
              </div>
            ` : ""}
            ${serviceText ? `
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#4B5563;">${escapeHtml(serviceLabel || "خدمة توقيع الدار")}:</span>
                <strong>${escapeHtml(serviceText)}</strong>
              </div>
            ` : ""}
            ${discountText ? `
              <div style="display:flex;justify-content:space-between;color:#15803D;">
                <span>${escapeHtml(discountLabel || "قيمة التوفير")}:</span>
                <strong>- ${escapeHtml(discountText)}</strong>
              </div>
            ` : ""}
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding:10px 12px;background:#FEF2F4;border:1.5px solid rgba(200,16,46,0.85);border-radius:10px;font-size:19px;color:#C8102E;">
              <strong>الإجمالي النهائي:</strong>
              <strong>${escapeHtml(totalText)}</strong>
            </div>
          </div>
        </div>

        <!-- الشروط والتواصل والختم -->
        <div style="display:flex;align-items:flex-start;gap:8px;padding:12px 14px;border-radius:12px;background:rgba(255,255,255,0.88);border:1px solid rgba(200,16,46,0.32);font-size:11.5px;color:#4B5563;line-height:1.8;margin-bottom:14px;">
          <span style="color:#C8102E;margin-top:2px;flex-shrink:0;">${PDF_ICONS.shield}</span>
          <div>${escapeHtml(footerNote || `وثيقة إلكترونية رسمية صادرة من ${siteName} — تحتفظ الدار بكامل السجل المرتبط برقم الفاتورة المرجعي.`)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:stretch;gap:14px;flex-wrap:wrap;">
          <div style="font-size:11.5px;color:#4B5563;line-height:1.9;">
            <div style="display:flex;align-items:center;gap:6px;"><span style="color:#C8102E;display:inline-flex;">${PDF_ICONS.mail}</span><span dir="ltr">info@safaqatkitabiya.com</span></div>
            <div style="display:flex;align-items:center;gap:6px;"><span style="color:#C8102E;display:inline-flex;">${PDF_ICONS.globe}</span><span dir="ltr">safaqatkitabiya.com</span></div>
            <div>شكراً لثقتكم بـ${escapeHtml(siteName)}.</div>
          </div>
          ${invoiceStampBlock(invoiceCode, verifyTotal || totalText, verifyEmail, verifyIssuedAt || issueDate)}
        </div>
      </div>
    </div>
  `;
}

export function updateSeoMeta({
  title,
  description,
  image,
  ogType = "website",
  price = "",
  currencyCode = "EGP",
  availability = "in stock",
  canonicalUrl = window.location.href,
  jsonLd = null,
  robots = "index, follow, max-image-preview:large"
}) {
  document.querySelector('meta[name="robots"]')?.setAttribute("content", robots);
  if (title) {
    document.title = title;
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", title);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", title);
  }
  if (description) {
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
  }
  const safeImage = safeUrl(image) || (String(image || "").startsWith("./assets/") ? image : "");
  if (safeImage) {
    document.querySelector('meta[property="og:image"]')?.setAttribute("content", safeImage);
    document.querySelector('meta[name="twitter:image"]')?.setAttribute("content", safeImage);
  }
  document.querySelector('meta[property="og:type"]')?.setAttribute("content", ogType);
  /* وسوم المنتج تُنشأ لصفحات الكتب فقط وتُحذف من غيرها، حتى لا تظهر
   * فارغة (سعر بلا قيمة) في الرئيسية وبقية الصفحات أمام الزواحف. */
  const productMeta = {
    "product:price:amount": ogType === "product" && price !== "" && price != null ? String(price) : null,
    "product:price:currency": ogType === "product" && price !== "" && price != null ? currencyCode : null,
    "product:availability": ogType === "product" ? availability : null
  };
  for (const [property, content] of Object.entries(productMeta)) {
    let el = document.querySelector(`meta[property="${property}"]`);
    if (content == null) { el?.remove(); continue; }
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute("property", property);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  }
  /* توحيد النطاق: canonical وog:url دائماً على الأصل بلا www، بلا بارامترات تتبع —
   * حتى لو زار المستخدم عبر www أو حمل الرابط utm/fbclid. */
  const safeCanonical = normalizeSiteUrl(canonicalUrl, window.location.href);
  document.getElementById("seo-canonical")?.setAttribute("href", safeCanonical);
  document.querySelector('meta[property="og:url"]')?.setAttribute("content", safeCanonical);

  if (jsonLd) {
    const el = document.getElementById("seo-jsonld");
    if (el) el.textContent = JSON.stringify(jsonLd);
  }
}

export function printInvoiceDocument(html) {
  const area = document.getElementById("print-invoice-area");
  if (!area) return;
  area.innerHTML = html;

  const imgs = Array.from(area.querySelectorAll("img"));
  const waitImages = imgs.map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise((res) => {
      img.onload = res;
      img.onerror = res;
    });
  });

  Promise.race([
    Promise.all(waitImages),
    new Promise((res) => setTimeout(res, 1800))
  ]).then(() => {
    setTimeout(() => window.print(), 100);
  });
}

if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("btn-modal-close")?.addEventListener("click", closeModal);
  document.getElementById("modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const confirmOpen = !document.getElementById("confirm-backdrop")?.classList.contains("hidden");
    if (confirmOpen) return; // يتعامل معها مستمع confirmAction نفسه
    const modalOpen = !document.getElementById("modal-backdrop")?.classList.contains("hidden");
    if (modalOpen) closeModal();
  });
});
