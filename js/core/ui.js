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

export function showToast(message, type = "info", duration = 3600) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const iconMap = {
    success: "check-circle-2",
    danger: "alert-octagon",
    warning: "alert-triangle",
    info: "info"
  };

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
  title = "تأكيد الإجراء",
  message = "هل أنت متأكد من المتابعة؟",
  confirmText = "نعم، تأكيد",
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

    const cleanup = (val) => {
      backdrop.classList.add("hidden");
      btnAccept.onclick = null;
      btnCancel.onclick = null;
      resolve(val);
    };
    btnAccept.onclick = () => cleanup(true);
    btnCancel.onclick = () => cleanup(false);
  });
}

/**
 * البحث الذكي الفوري (يقترح من أول حرفين)
 */
export function attachSmartSearch({ inputEl, dropdownEl, getItems, onSelect, emptyText = "لا توجد نتائج مطابقة" }) {
  if (!inputEl || !dropdownEl) return;

  const render = () => {
    const q = inputEl.value.trim().toLowerCase();
    if (q.length < 2) {
      dropdownEl.classList.add("hidden");
      dropdownEl.innerHTML = "";
      return;
    }

    const matches = (getItems() || [])
      .filter((it) => `${it.title || ""} ${it.subtitle || ""} ${it.keywords || ""}`.toLowerCase().includes(q))
      .slice(0, 8);

    if (matches.length === 0) {
      dropdownEl.innerHTML = `<div class="smart-item"><small>${escapeHtml(emptyText)}</small></div>`;
      dropdownEl.classList.remove("hidden");
      return;
    }

    dropdownEl.innerHTML = matches.map((m, i) => `
      <div class="smart-item" data-idx="${i}">
        ${m.image
          ? `<img class="smart-item-thumb" src="${escapeHtml(m.image)}" alt="" />`
          : `<div class="smart-item-thumb">${escapeHtml((m.title || "ص").charAt(0))}</div>`
        }
        <div class="smart-item-info">
          <strong>${escapeHtml(m.title)}</strong>
          <small>${escapeHtml(m.subtitle || "")}</small>
        </div>
      </div>
    `).join("");

    dropdownEl.classList.remove("hidden");
    dropdownEl.querySelectorAll("[data-idx]").forEach((row) => {
      row.addEventListener("click", () => {
        const chosen = matches[Number(row.getAttribute("data-idx"))];
        dropdownEl.classList.add("hidden");
        if (chosen && onSelect) onSelect(chosen);
      });
    });
  };

  inputEl.addEventListener("input", render);
  inputEl.addEventListener("focus", render);
  document.addEventListener("click", (e) => {
    if (!inputEl.contains(e.target) && !dropdownEl.contains(e.target)) {
      dropdownEl.classList.add("hidden");
    }
  });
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

export function updateSeoMeta({ title, description, jsonLd }) {
  if (title) {
    document.title = title;
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", title);
  }
  if (description) {
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
  }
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
    if (e.target.id === "modal-backdrop") closeModal();
  });
});
