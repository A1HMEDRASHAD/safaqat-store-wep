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
 * 1. الشريط السفلي العائم المتكيّف مع التظليل المنسحب السلس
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
      class="dock-icon-btn ${item.id === activeId ? "active" : ""} ${item.variant ? `ctx-${item.variant}` : ""}"
      data-dock-idx="${idx}"
      aria-label="${escapeHtml(item.label || "")}"
      title="${escapeHtml(item.label || "")}"
    >
      <i data-lucide="${escapeHtml(item.icon)}"></i>
      ${item.showText && item.label ? `<span>${escapeHtml(item.label)}</span>` : ""}
    </button>
  `).join("");

  refreshIcons(wrap);

  wrap.querySelectorAll(".dock-icon-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = items[Number(btn.getAttribute("data-dock-idx"))];
      if (!chosen) return;
      if (mode === "main") {
        wrap.querySelectorAll(".dock-icon-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        moveDockIndicatorTo(btn);
      }
      if (typeof chosen.onClick === "function") chosen.onClick();
    });
  });

  requestAnimationFrame(() => {
    const activeBtn = wrap.querySelector(".dock-icon-btn.active");
    if (activeBtn && mode === "main") {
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
  const dockRect = dock.getBoundingClientRect();
  const btnRect = btnEl.getBoundingClientRect();
  indicator.style.width = `${btnRect.width}px`;
  indicator.style.transform = `translateX(${btnRect.left - dockRect.left}px)`;
  indicator.classList.add("visible");
}

window.addEventListener("resize", () => {
  if (currentDockMode === "main") {
    const activeBtn = document.querySelector("#dock-items-wrap .dock-icon-btn.active");
    if (activeBtn) moveDockIndicatorTo(activeBtn);
  }
});

/* ============================================================================
 * 2. محرك الكتاب ثلاثي الأبعاد 360° المنعدم الجاذبية (مع الغلاف الخلفي)
 * ========================================================================== */

export function build3DBookHtml(book, { compact = false, showHint = true } = {}) {
  const title = escapeHtml(book.title || "");
  const author = escapeHtml(book.authorName || "");
  const backHtml = book.backCoverUrl
    ? `<img src="${escapeHtml(book.backCoverUrl)}" alt="الغلاف الخلفي لـ ${title}" />`
    : `
      <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
        <i data-lucide="book-open" style="width:28px;height:28px;opacity:0.9;"></i>
        <strong style="font-size:0.92rem;line-height:1.4;">${title}</strong>
        <small style="opacity:0.85;font-size:0.75rem;">${author}</small>
        <p style="font-size:0.7rem;opacity:0.8;line-height:1.5;margin-top:4px;">
          ${escapeHtml((book.description || "إصدار دار صفقات كتابية").slice(0, 95))}
        </p>
      </div>
    `;

  return `
    <div class="book-3d-stage" data-3d-stage>
      <div class="book-3d-float">
        <div class="book-3d-object ${compact ? "compact" : ""}" data-3d-book>
          <div class="book-3d-face book-3d-front">
            ${book.coverUrl
              ? `<img src="${escapeHtml(book.coverUrl)}" alt="${title}" />`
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
          <i data-lucide="move-3d" style="width:14px;height:14px;color:var(--brand-500);"></i>
          <span>اسحب الكتاب ولفّه 360°</span>
        </div>
      ` : ""}
    </div>
  `;
}

export function bind3DBookInteractions(root) {
  root.querySelectorAll("[data-3d-book]").forEach((el) => {
    let rotY = -20;
    let rotX = 6;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let autoSpin = true;
    let rafId = null;

    const applyTransform = () => {
      el.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
    };

    const tick = () => {
      if (!document.body.contains(el)) return;
      if (autoSpin && !dragging) {
        rotY = (rotY + 0.35) % 360;
        applyTransform();
      }
      rafId = requestAnimationFrame(tick);
    };
    applyTransform();
    rafId = requestAnimationFrame(tick);

    const onDown = (e) => {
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
      // يعود للدوران الهادئ بعد 4 ثوانٍ من ترك المستخدم
      setTimeout(() => { if (!dragging) autoSpin = true; }, 4000);
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
  });
}

/* ============================================================================
 * 3. مكعب أيقونة تطبيق «ص» 360° (نفس الأيقونة على جميع الاتجاهات)
 * ========================================================================== */

export function build3DAppCubeHtml(iconUrl, appName = "ص") {
  const faceInner = iconUrl
    ? `<img src="${escapeHtml(iconUrl)}" alt="تطبيق ${escapeHtml(appName)}" />`
    : `<span>${escapeHtml(appName.slice(0, 2))}</span>`;

  return `
    <div class="app-3d-stage">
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
    let rotX = 12;
    let rotY = 24;
    let dragging = false;
    let sx = 0;
    let sy = 0;

    cube.addEventListener("pointerdown", (e) => {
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
      setTimeout(() => {
        if (!dragging) {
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
 * 4. الحفظ التلقائي المؤقت للنماذج (Draft Auto-Save)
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
 * 5. النوافذ الزجاجية والإشعارات والفواتير وSEO
 * ========================================================================== */

export function showToast(message, type = "info", duration = 3600) {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const iconMap = { success: "check-circle-2", danger: "alert-octagon", warning: "alert-triangle", info: "info" };
  const toast = document.createElement("div");
  toast.className = `toast-item ${type}`;
  toast.innerHTML = `<i data-lucide="${iconMap[type] || "info"}"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  refreshIcons(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transition = "opacity 0.25s ease";
    setTimeout(() => toast.remove(), 260);
  }, duration);
}

export function openModal({ title, icon = "sparkles", bodyHtml = "", footerHtml = "", size = "md" }) {
  const backdrop = document.getElementById("modal-backdrop");
  const dialog = document.getElementById("modal-dialog");
  dialog.classList.toggle("modal-lg", size === "lg");
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-icon").setAttribute("data-lucide", icon);
  document.getElementById("modal-body").innerHTML = bodyHtml;
  const footer = document.getElementById("modal-footer");
  footer.innerHTML = footerHtml;
  footer.classList.toggle("hidden", !footerHtml);
  backdrop.classList.remove("hidden");
  refreshIcons(dialog);
}

export function closeModal() {
  document.getElementById("modal-backdrop").classList.add("hidden");
  document.getElementById("modal-body").innerHTML = "";
  document.getElementById("modal-footer").innerHTML = "";
}

export function confirmAction({
  title = "تأكيد",
  message = "متأكد من الخطوة دي؟",
  confirmText = "أيوه، تأكيد",
  cancelText = "تراجع",
  danger = false
} = {}) {
  return new Promise((resolve) => {
    const backdrop = document.getElementById("confirm-backdrop");
    const iconWrap = document.getElementById("confirm-icon-wrap");
    const iconEl = document.getElementById("confirm-icon");
    const btnAccept = document.getElementById("btn-confirm-accept");
    const btnCancel = document.getElementById("btn-confirm-cancel");

    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-message").textContent = message;
    btnAccept.textContent = confirmText;
    btnCancel.textContent = cancelText;
    btnAccept.className = danger ? "btn btn-danger" : "btn btn-primary";
    iconWrap.classList.toggle("danger", danger);
    iconEl.setAttribute("data-lucide", danger ? "alert-triangle" : "help-circle");

    backdrop.classList.remove("hidden");
    refreshIcons(backdrop);

    const done = (v) => {
      backdrop.classList.add("hidden");
      btnAccept.onclick = null;
      btnCancel.onclick = null;
      resolve(v);
    };
    btnAccept.onclick = () => done(true);
    btnCancel.onclick = () => done(false);
  });
}

/**
 * توليد رقم فاتورة طويل وفريد بدون علامة #
 */
export function generateLongInvoiceCode(prefix = "SFQ") {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(10000000 + Math.random() * 90000000);
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function formatCurrency(amount, currency = "ر.س") {
  return `${Number(amount || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${currency}`;
}

export function formatDateArabic(ts) {
  if (!ts) return "—";
  const d = typeof ts?.toDate === "function" ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" });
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

/**
 * تحديث وسوم الفهرسة وبنية المتجر (Google Search & YouTube Shopping / Open Graph)
 */
export function updateSeoMeta({
  title,
  description,
  image,
  ogType = "website",
  price = "",
  currencyCode = "SAR",
  availability = "in stock",
  canonicalUrl = window.location.href,
  jsonLd = null
}) {
  if (title) {
    document.title = title;
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", title);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", title);
  }
  if (description) {
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
  }
  if (image) {
    document.querySelector('meta[property="og:image"]')?.setAttribute("content", image);
    document.querySelector('meta[name="twitter:image"]')?.setAttribute("content", image);
  }
  document.querySelector('meta[property="og:type"]')?.setAttribute("content", ogType);
  document.querySelector('meta[property="product:price:amount"]')?.setAttribute("content", String(price ?? ""));
  document.querySelector('meta[property="product:price:currency"]')?.setAttribute("content", currencyCode);
  document.querySelector('meta[property="product:availability"]')?.setAttribute("content", availability);
  document.getElementById("seo-canonical")?.setAttribute("href", canonicalUrl);

  if (jsonLd) {
    const el = document.getElementById("seo-jsonld");
    if (el) el.textContent = JSON.stringify(jsonLd);
  }
}

export function printInvoiceDocument(html) {
  const area = document.getElementById("print-invoice-area");
  if (!area) return;
  area.innerHTML = html;
  setTimeout(() => window.print(), 120);
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("btn-modal-close")?.addEventListener("click", closeModal);
  document.getElementById("modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
});
