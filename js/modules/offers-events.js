import {
  Store,
  addToCart,
  ensureBundles,
  ensureEvents,
  ensureDistributors
} from "../core/store.js";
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
  event: { label: "الفعاليات", icon: "mic" },
  competition: { label: "المسابقات", icon: "trophy" },
  offer: { label: "عروض موسمية", icon: "tag" }
};

let activeEventFilter = "all";
let activeCountryFilter = "all";

/* ============================================================================
 * 1. العروض والباكجات المجمّعة
 * ========================================================================== */
export async function renderOffers(container, ctx) {
  await ensureBundles();
  const currency = Store.settings.currency || "ر.س";
  const discountedBooks = Store.books.filter(
    (b) => b.oldPaperPrice && Number(b.oldPaperPrice) > Number(b.paperPrice || 0)
  );

  updateSeoMeta({
    title: `${Store.labels.offersSection} | ${Store.labels.siteName}`,
    description: `أقوى عروض الباكجات والخصومات الحصرية من ${Store.labels.siteName}.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon-512.png"
  });

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title"><i data-lucide="gift"></i><span>${escapeHtml(Store.labels.offersSection)}</span></h1>
    </div>

    <section>
      <div class="section-header">
        <h2 class="section-title"><i data-lucide="package"></i><span>باكجات التوفير (${Store.bundles.length})</span></h2>
      </div>

      ${Store.bundles.length === 0 ? `
        <div class="glass-card empty-state"><i data-lucide="gift"></i><p>مفيش باكجات حالياً — ترقّب عروضنا الحلوة قريب!</p></div>
      ` : `
        <div class="cards-grid">
          ${Store.bundles.map((bnd) => {
            const books = (bnd.bookIds || []).map((id) => Store.books.find((b) => b.id === id)).filter(Boolean);
            const save = Math.max(0, Number(bnd.originalTotalPrice || 0) - Number(bnd.bundlePrice || 0));
            return `
              <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:11px;">
                ${bnd.coverUrl
                  ? `<img src="${escapeHtml(bnd.coverUrl)}" style="width:100%;height:175px;object-fit:cover;border-radius:14px;" alt="${escapeHtml(bnd.title)}" loading="lazy" />`
                  : `<div style="height:120px;border-radius:14px;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;"><i data-lucide="gift" style="width:34px;height:34px;"></i></div>`
                }
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="badge badge-brand">باكج خاص</span>
                  ${save > 0 ? `<span class="discount-ribbon-anim">وفر ${formatCurrency(save, currency)}</span>` : ""}
                </div>
                <h3>${escapeHtml(bnd.title)}</h3>
                ${bnd.description ? `<p class="text-muted" style="font-size:0.85rem;">${escapeHtml(bnd.description)}</p>` : ""}

                ${books.length > 0 ? `
                  <div style="display:flex;flex-direction:column;gap:4px;padding:10px;border-radius:var(--radius-sm);background:var(--bg-paper);">
                    <small class="text-muted" style="font-weight:700;">جوه الباكج (${books.length} كتب):</small>
                    ${books.map((b) => `
                      <button type="button" class="link-btn" style="text-align:right;font-size:0.83rem;" data-open-book="${escapeHtml(b.id)}">• ${escapeHtml(b.title)}</button>
                    `).join("")}
                  </div>
                ` : ""}

                <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px solid var(--glass-border);">
                  <div>
                    <span class="price-tag" style="font-size:1.15rem;">${formatCurrency(bnd.bundlePrice || 0, currency)}</span>
                    ${bnd.originalTotalPrice > bnd.bundlePrice ? `<span class="price-old">${formatCurrency(bnd.originalTotalPrice, currency)}</span>` : ""}
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" data-add-bundle="${escapeHtml(bnd.id)}">
                    <i data-lucide="shopping-bag"></i><span>أضف للسلة</span>
                  </button>
                </div>
              </article>
            `;
          }).join("")}
        </div>
      `}
    </section>

    ${discountedBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="percent"></i><span>كتب عليها خصم (${discountedBooks.length})</span></h2>
        </div>
        <div class="books-grid ${Store.viewMode === "shelf" ? "shelf-mode" : ""}">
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
      showToast(`ضفنا باكج «${bnd.title}» لسلتك!`, "success");
    });
  });

  bindBookCardEvents(container, ctx);
  refreshIcons(container);
}

/* ============================================================================
 * 2. المعارض والفعاليات والمسابقات
 * ========================================================================== */
export async function renderEvents(container, ctx) {
  await ensureEvents();
  updateSeoMeta({
    title: `${Store.labels.eventsSection} | ${Store.labels.siteName}`,
    description: `أحدث معارض الكتاب والندوات والمسابقات الأدبية في ${Store.labels.siteName}.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon-512.png"
  });

  const filtered = activeEventFilter === "all"
    ? Store.events
    : Store.events.filter((e) => e.type === activeEventFilter);

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title"><i data-lucide="calendar-days"></i><span>${escapeHtml(Store.labels.eventsSection)}</span></h1>
    </div>

    <div class="pills-strip">
      ${Object.entries(EVENT_TYPE_META).map(([k, meta]) => `
        <button type="button" class="pill-btn ${activeEventFilter === k ? "active" : ""}" data-ev-flt="${k}">
          <i data-lucide="${meta.icon}"></i><span>${meta.label}</span>
        </button>
      `).join("")}
    </div>

    ${filtered.length === 0 ? `
      <div class="glass-card empty-state"><i data-lucide="calendar-x"></i><p>مفيش فعاليات في القسم ده حالياً.</p></div>
    ` : `
      <div class="cards-grid">
        ${filtered.map((ev) => {
          const meta = EVENT_TYPE_META[ev.type] || EVENT_TYPE_META.event;
          return `
            <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
              ${ev.imageUrl ? `<img src="${escapeHtml(ev.imageUrl)}" style="width:100%;height:175px;object-fit:cover;border-radius:14px;" alt="${escapeHtml(ev.title)}" loading="lazy" />` : ""}
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="badge badge-brand">${meta.label}</span>
                ${ev.dateLabel ? `<span class="badge badge-neutral">${escapeHtml(ev.dateLabel)}</span>` : ""}
              </div>
              <h3>${escapeHtml(ev.title)}</h3>
              ${ev.description ? `<p class="text-muted" style="font-size:0.86rem;line-height:1.7;">${escapeHtml(ev.description)}</p>` : ""}
              <div style="display:flex;flex-direction:column;gap:4px;font-size:0.84rem;color:var(--text-secondary);">
                ${ev.location ? `<div style="display:flex;align-items:center;gap:6px;"><i data-lucide="map-pin" style="width:15px;height:15px;color:var(--brand-500);"></i><span>${escapeHtml(ev.location)}</span></div>` : ""}
                ${ev.boothNumber ? `<div style="display:flex;align-items:center;gap:6px;"><i data-lucide="store" style="width:15px;height:15px;color:var(--brand-500);"></i><span>الجناح: <strong>${escapeHtml(ev.boothNumber)}</strong></span></div>` : ""}
              </div>
              ${ev.ctaUrl ? `
                <div style="margin-top:auto;padding-top:10px;">
                  <a href="${escapeHtml(ev.ctaUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm btn-block">
                    <i data-lucide="external-link"></i><span>${escapeHtml(ev.ctaText || "شوف التفاصيل")}</span>
                  </a>
                </div>
              ` : ""}
            </article>
          `;
        }).join("")}
      </div>
    `}
  `;

  container.querySelectorAll("[data-ev-flt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeEventFilter = btn.getAttribute("data-ev-flt");
      renderEvents(container, ctx);
    });
  });

  refreshIcons(container);
}

/* ============================================================================
 * 3. دليل نقاط التوزيع والمكتبات المعتمدة (الدول، المدن، وخرائط جوجل GPS)
 * ========================================================================== */
export async function renderDistribution(container, ctx) {
  await ensureDistributors();
  updateSeoMeta({
    title: `${Store.labels.distributionSection} | ${Store.labels.siteName}`,
    description: `اعرف فين تلاقي كتب ${Store.labels.siteName} في المكتبات ونقاط التوزيع المعتمدة في بلدك.`
  });

  const countries = Array.from(new Set(Store.distributors.map((d) => d.country).filter(Boolean)));
  const list = activeCountryFilter === "all"
    ? Store.distributors
    : Store.distributors.filter((d) => d.country === activeCountryFilter);

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title"><i data-lucide="store"></i><span>${escapeHtml(Store.labels.distributionSection || "نقاط التوزيع والمكتبات")}</span></h1>
    </div>

    ${countries.length > 0 ? `
      <div class="pills-strip">
        <button type="button" class="pill-btn ${activeCountryFilter === "all" ? "active" : ""}" data-dp-country="all">
          كل الدول (${Store.distributors.length})
        </button>
        ${countries.map((c) => `
          <button type="button" class="pill-btn ${activeCountryFilter === c ? "active" : ""}" data-dp-country="${escapeHtml(c)}">
            ${escapeHtml(c)}
          </button>
        `).join("")}
      </div>
    ` : ""}

    ${list.length === 0 ? `
      <div class="glass-card empty-state">
        <i data-lucide="map-pin"></i>
        <p>قريباً هنضيف نقاط التوزيع والمكتبات المعتمدة في مدينتك، وتقدر دايماً تطلب مباشرة من متجرنا ونوصّلك لحد الباب!</p>
      </div>
    ` : `
      <div class="cards-grid">
        ${list.map((dp) => `
          <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;align-items:center;gap:11px;">
              <div style="width:44px;height:44px;border-radius:14px;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                <i data-lucide="store"></i>
              </div>
              <div>
                <h3 style="font-size:1.05rem;">${escapeHtml(dp.name)}</h3>
                <span class="badge badge-neutral">${escapeHtml(dp.country || "")} • ${escapeHtml(dp.region || "")}</span>
              </div>
            </div>

            ${dp.address ? `<p class="text-muted" style="font-size:0.86rem;">${escapeHtml(dp.address)}</p>` : ""}
            ${dp.phone ? `<div class="text-muted ltr-text" style="text-align:right;font-size:0.84rem;">هاتف: <strong>${escapeHtml(dp.phone)}</strong></div>` : ""}

            ${dp.mapsUrl ? `
              <div style="margin-top:auto;padding-top:8px;">
                <a href="${escapeHtml(dp.mapsUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm btn-block">
                  <i data-lucide="map-pin"></i>
                  <span>افتح الموقع على خرائط جوجل</span>
                </a>
              </div>
            ` : ""}
          </article>
        `).join("")}
      </div>
    `}
  `;

  container.querySelectorAll("[data-dp-country]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCountryFilter = btn.getAttribute("data-dp-country");
      renderDistribution(container, ctx);
    });
  });

  refreshIcons(container);
}
