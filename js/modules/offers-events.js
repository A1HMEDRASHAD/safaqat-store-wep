import { Store, addToCart } from "../core/store.js";
import { buildBookCardHtml, bindBookCardEvents } from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  formatCurrency,
  updateSeoMeta
} from "../core/ui.js";

const EVENT_TYPE_META = {
  all: { label: "الكل", icon: "sparkles" },
  exhibition: { label: "معارض الكتاب", icon: "book-marked" },
  event: { label: "الفعاليات والندوات", icon: "mic" },
  competition: { label: "المسابقات الأدبية", icon: "trophy" },
  offer: { label: "عروض موسمية", icon: "tag" }
};

let activeEventFilter = "all";

/* ============================================================================
 * 1. صفحة العروض والباكجات
 * ========================================================================== */
export async function renderOffers(container, ctx) {
  const currency = Store.settings.currency || "ر.س";
  const discountedBooks = Store.books.filter(
    (b) => b.oldPaperPrice && Number(b.oldPaperPrice) > Number(b.paperPrice || 0)
  );

  updateSeoMeta({
    title: `${Store.labels.offersSection} | ${Store.labels.siteName}`,
    description: `استفد من أحدث عروض الباكجات المجمّعة والكتب المخفّضة في ${Store.labels.siteName}.`
  });

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title">
        <i data-lucide="gift"></i>
        <span>${escapeHtml(Store.labels.offersSection)}</span>
      </h1>
    </div>

    <!-- قسم الباكجات المجمّعة -->
    <section>
      <div class="section-header">
        <h2 class="section-title">
          <i data-lucide="package"></i>
          <span>باكجات الروايات والكتب (${Store.bundles.length})</span>
        </h2>
      </div>

      ${Store.bundles.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="gift"></i>
          <p>لا توجد باكجات مجمّعة متاحة حالياً، ترقّب عروضنا القادمة.</p>
        </div>
      ` : `
        <div class="cards-grid">
          ${Store.bundles.map((bnd) => {
            const includedBooks = (bnd.bookIds || [])
              .map((id) => Store.books.find((b) => b.id === id))
              .filter(Boolean);
            const saveAmount = Math.max(0, Number(bnd.originalTotalPrice || 0) - Number(bnd.bundlePrice || 0));

            return `
              <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;">
                ${bnd.coverUrl
                  ? `<img src="${escapeHtml(bnd.coverUrl)}" style="width:100%;height:180px;object-fit:cover;border-radius:14px;" alt="${escapeHtml(bnd.title)}" />`
                  : `<div style="height:130px;border-radius:14px;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;"><i data-lucide="gift" style="width:36px;height:36px;"></i></div>`
                }

                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="badge badge-brand">باكج خاص</span>
                  ${saveAmount > 0 ? `<span class="badge badge-success">توفير ${formatCurrency(saveAmount, currency)}</span>` : ""}
                </div>

                <h3>${escapeHtml(bnd.title)}</h3>
                ${bnd.description ? `<p class="text-muted" style="font-size:0.86rem;">${escapeHtml(bnd.description)}</p>` : ""}

                ${includedBooks.length > 0 ? `
                  <div style="display:flex;flex-direction:column;gap:5px;padding:10px;border-radius:var(--radius-sm);background:var(--bg-paper);">
                    <small class="text-muted" style="font-weight:700;">يشمل هذا العرض (${includedBooks.length} إصدارات):</small>
                    ${includedBooks.map((b) => `
                      <button type="button" class="link-btn" style="text-align:right;font-size:0.84rem;" data-open-book="${escapeHtml(b.id)}">
                        • ${escapeHtml(b.title)}
                      </button>
                    `).join("")}
                  </div>
                ` : ""}

                <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid var(--glass-border);">
                  <div>
                    <span class="price-tag" style="font-size:1.15rem;">${formatCurrency(bnd.bundlePrice || 0, currency)}</span>
                    ${bnd.originalTotalPrice > bnd.bundlePrice
                      ? `<span class="price-old">${formatCurrency(bnd.originalTotalPrice, currency)}</span>`
                      : ""
                    }
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" data-add-bundle="${escapeHtml(bnd.id)}">
                    <i data-lucide="shopping-bag"></i>
                    <span>أضف للسلة</span>
                  </button>
                </div>
              </article>
            `;
          }).join("")}
        </div>
      `}
    </section>

    <!-- الكتب المخفضة -->
    ${discountedBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="percent"></i>
            <span>إصدارات بخصم خاص (${discountedBooks.length})</span>
          </h2>
        </div>
        <div class="books-grid">
          ${discountedBooks.map(buildBookCardHtml).join("")}
        </div>
      </section>
    ` : ""}
  `;

  container.querySelectorAll("[data-add-bundle]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const bnd = Store.bundles.find((x) => x.id === btn.getAttribute("data-add-bundle"));
      if (!bnd) return;
      await addToCart({
        id: bnd.id,
        type: "bundle",
        title: `باكج: ${bnd.title}`,
        unitPrice: bnd.bundlePrice || 0,
        image: bnd.coverUrl || "",
        qty: 1
      });
      showToast(`تمت إضافة «${bnd.title}» إلى سلتك.`, "success");
    });
  });

  bindBookCardEvents(container, ctx);
  refreshIcons(container);
}

/* ============================================================================
 * 2. صفحة المعارض والفعاليات والمسابقات
 * ========================================================================== */
export async function renderEvents(container, ctx) {
  updateSeoMeta({
    title: `${Store.labels.eventsSection} | ${Store.labels.siteName}`,
    description: `تابع مشاركات ${Store.labels.siteName} في معارض الكتاب، الندوات، والمسابقات الأدبية.`
  });

  const filtered = activeEventFilter === "all"
    ? Store.events
    : Store.events.filter((e) => e.type === activeEventFilter);

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title">
        <i data-lucide="calendar-days"></i>
        <span>${escapeHtml(Store.labels.eventsSection)}</span>
      </h1>
    </div>

    <div class="tabs-bar">
      ${Object.entries(EVENT_TYPE_META).map(([key, meta]) => `
        <button type="button" class="tab-btn ${activeEventFilter === key ? "active" : ""}" data-ev-filter="${key}">
          <i data-lucide="${meta.icon}"></i>
          <span>${meta.label}</span>
        </button>
      `).join("")}
    </div>

    ${filtered.length === 0 ? `
      <div class="glass-card empty-state">
        <i data-lucide="calendar-x"></i>
        <p>لا توجد فعاليات منشورة ضمن هذا التصنيف حالياً.</p>
      </div>
    ` : `
      <div class="cards-grid">
        ${filtered.map((ev) => {
          const meta = EVENT_TYPE_META[ev.type] || EVENT_TYPE_META.event;
          return `
            <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
              ${ev.imageUrl
                ? `<img src="${escapeHtml(ev.imageUrl)}" style="width:100%;height:175px;object-fit:cover;border-radius:14px;" alt="${escapeHtml(ev.title)}" />`
                : ""
              }
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="badge badge-brand">${meta.label}</span>
                ${ev.dateLabel ? `<span class="badge badge-neutral">${escapeHtml(ev.dateLabel)}</span>` : ""}
              </div>

              <h3>${escapeHtml(ev.title)}</h3>
              ${ev.description ? `<p class="text-muted" style="font-size:0.88rem;line-height:1.7;">${escapeHtml(ev.description)}</p>` : ""}

              <div style="display:flex;flex-direction:column;gap:5px;font-size:0.84rem;color:var(--text-secondary);">
                ${ev.location ? `
                  <div style="display:flex;align-items:center;gap:6px;">
                    <i data-lucide="map-pin" style="width:15px;height:15px;color:var(--brand-500);"></i>
                    <span>${escapeHtml(ev.location)}</span>
                  </div>
                ` : ""}
                ${ev.boothNumber ? `
                  <div style="display:flex;align-items:center;gap:6px;">
                    <i data-lucide="store" style="width:15px;height:15px;color:var(--brand-500);"></i>
                    <span>رقم الجناح: <strong>${escapeHtml(ev.boothNumber)}</strong></span>
                  </div>
                ` : ""}
              </div>

              ${ev.ctaUrl ? `
                <div style="margin-top:auto;padding-top:10px;">
                  <a href="${escapeHtml(ev.ctaUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm btn-block">
                    <i data-lucide="external-link"></i>
                    <span>${escapeHtml(ev.ctaText || "التفاصيل والمشاركة")}</span>
                  </a>
                </div>
              ` : ""}
            </article>
          `;
        }).join("")}
      </div>
    `}
  `;

  container.querySelectorAll("[data-ev-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeEventFilter = btn.getAttribute("data-ev-filter");
      renderEvents(container, ctx);
    });
  });

  refreshIcons(container);
}
