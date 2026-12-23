import {
  Store,
  addToCart,
  ensureBundles,
  ensureBookById,
  ensureEvents,
  ensureDistributors
} from "../core/store.js";
import { eventsContractsTabsHtml } from "./contracts-view.js";
import {
  serverBookHref,
  serverBundleHref,
  storedBundlePageHref,
  autoBundlePageHref,
  parseBundleIds,
  pageHref,
  SITE_ORIGIN,
  saadAutoBundlePath,
  saadStoredBundlePath,
  saadOpenInAppUrl
} from "../core/links.js";
import {
  buildBookBundleCardHtml,
  bindBookBundleEvents,
  shareBundleLink
} from "./book-bundles.js";
import {
  buildBookCardHtml,
  bindBookCardEvents,
  buildSubscriptionShowcaseHtml
} from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  showToast,
  formatCurrency,
  updateSeoMeta,
  runButtonAction,
  triggerActionBurst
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

/** بطاقة باكج مخزّن واحدة — نفسها في قائمة العروض وفي فتح رابط
 * ?p=bundle&id=... حتى يرى المستلم نفس الباكج والسعر وزرّي السلة والمشاركة. */
function buildStoredBundleCardHtml(bnd, currency) {
  const books = (bnd.bookIds || [])
    .map((id) => Store.books.find((b) => b.id === id))
    .filter(Boolean);
  const save = Math.max(
    0,
    Number(bnd.originalTotalPrice || 0) - Number(bnd.bundlePrice || 0)
  );
  return `
    <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;">
      ${bnd.coverUrl
        ? `<img src="${escapeHtml(safeUrl(bnd.coverUrl))}" style="width:100%;height:185px;object-fit:cover;border-radius:var(--r-media, 6px);" alt="${escapeHtml(bnd.title)}" loading="lazy" decoding="async" />`
        : `<div style="height:132px;border-radius:14px;background:var(--brand-soft);color:var(--brand-text,#A3243A);display:flex;align-items:center;justify-content:center;"><i data-lucide="gift" class="icon-float" style="width:36px;height:36px;"></i></div>`
      }

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="badge badge-brand">
          <i data-lucide="sparkles"></i>
          <span>باكج خاص</span>
        </span>
        ${save > 0 ? `
          <span class="discount-ribbon-anim">
            <i data-lucide="tag" style="width:12px;height:12px;"></i>
            <span>وفر ${formatCurrency(save, currency)}</span>
          </span>
        ` : ""}
      </div>

      <h3 style="font-size:1.08rem;"><a href="${escapeHtml(storedBundlePageHref(bnd.id))}">${escapeHtml(bnd.title)}</a></h3>
      ${bnd.description ? `<p class="text-muted" style="font-size:0.86rem;line-height:1.7;">${escapeHtml(bnd.description)}</p>` : ""}

      ${books.length > 0 ? `
        <div style="display:flex;flex-direction:column;gap:6px;padding:11px 12px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);">
          <small class="text-muted" style="font-weight:700;display:inline-flex;align-items:center;gap:5px;">
            <i data-lucide="library" style="width:14px;height:14px;color:var(--brand-500);"></i>
            <span>محتويات الباكج (${books.length} كتب):</span>
          </small>
          ${books.map((b) => `
            <a class="link-btn" style="text-align:right;font-size:0.84rem;display:inline-flex;align-items:center;gap:6px;" href="${escapeHtml(serverBookHref(b.id))}" data-open-book="${escapeHtml(b.id)}">
              <i data-lucide="book-open" style="width:13px;height:13px;color:var(--brand-500);flex-shrink:0;"></i>
              <span>${escapeHtml(b.title)}</span>
            </a>
          `).join("")}
        </div>
      ` : ""}

      <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:11px;border-top:1px solid var(--glass-border);">
        <div>
          <span class="price-tag" style="font-size:1.18rem;">${formatCurrency(bnd.bundlePrice || 0, currency)}</span>
          ${Number(bnd.originalTotalPrice || 0) > Number(bnd.bundlePrice || 0) ? `<span class="price-old">${formatCurrency(bnd.originalTotalPrice, currency)}</span>` : ""}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
          <button type="button" class="btn btn-ghost btn-sm" data-share-stored-bundle="${escapeHtml(bnd.id)}" aria-label="مشاركة الباكج أو نسخ رابطه" title="مشاركة / نسخ الرابط">
            <i data-lucide="share-2"></i>
            <span>مشاركة</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" data-add-bundle="${escapeHtml(bnd.id)}">
            <i data-lucide="shopping-bag"></i>
            <span>أضف للسلة</span>
          </button>
        </div>
      </div>
    </article>
  `;
}

function bindStoredBundleEvents(container) {
  container.querySelectorAll("[data-share-stored-bundle]").forEach((btn) => {
    if (btn.dataset.boundShareBundle === "1") return;
    btn.dataset.boundShareBundle = "1";
    btn.addEventListener("click", () => {
      const bnd = Store.bundles.find((x) => x.id === btn.getAttribute("data-share-stored-bundle"));
      if (!bnd) return;
      shareBundleLink(
        {
          title: bnd.title,
          text: `شوف باكج «${bnd.title}» من ${Store.labels.siteName}`,
          url: serverBundleHref(bnd.id)
        },
        btn
      );
    });
  });

  container.querySelectorAll("[data-add-bundle]").forEach((btn) => {
    if (btn.dataset.boundStoredBundle === "1") return;
    btn.dataset.boundStoredBundle = "1";
    btn.addEventListener("click", () => {
      const bnd = Store.bundles.find((x) => x.id === btn.getAttribute("data-add-bundle"));
      if (!bnd) return;

      runButtonAction(
        btn,
        async () => {
          const res = await addToCart({
            id: bnd.id,
            type: "bundle",
            title: `باكج: ${bnd.title}`,
            unitPrice: bnd.bundlePrice || 0,
            image: bnd.coverUrl || "",
            qty: 1,
            stock: bnd.stock ?? bnd.quantity ?? bnd.inventory
          });
          if (res?.busy) return false;
          if (res?.error) {
            showToast("هذا الباكج غير متاح للشراء حالياً.", "warning", 2600);
            return false;
          }
          showToast(
            res?.capped ? `وصلت لأقصى كمية متاحة من باكج «${bnd.title}».` : `تمت إضافة باكج «${bnd.title}» إلى السلة.`,
            res?.capped ? "warning" : "success",
            2600
          );
          return true;
        },
        {
          loadingText: "جاري الإضافة...",
          doneText: "تمت الإضافة",
          doneIcon: "check",
          doneDuration: 1000,
          burst: true,
          burstColor: "#16A34A"
        }
      );
    });
  });
}

function bundleSkeletonHtml() {
  return `
    <div class="boot-skeleton" aria-hidden="true">
      <div class="skeleton-block" style="height:56px;"></div>
      <div class="skeleton-block skeleton-card"></div>
    </div>
  `;
}

function bundleNotFoundHtml() {
  return `
    <div class="glass-card empty-state">
      <i data-lucide="gift"></i>
      <p>الباكج ده مش متاح حالياً — ممكن يكون اتشال أو رابطه اتغيّر.</p>
      <a class="btn btn-primary" href="${escapeHtml(pageHref("offers"))}">
        <i data-lucide="gift"></i>
        <span>شوف العروض والباكجات</span>
      </a>
    </div>
  `;
}

/** فتح رابط باكج داخل SPA:
 * ?p=bundle&ids=id1,id2 لباكج تلقائي بنفس كتبه، أو ?p=bundle&id=<storedId>
 * لباكج مخزّن (تُحمَّل الباكجات أولاً إن لم تكن محمّلة). */
export async function renderBundle(container, ctx) {
  const ids = parseBundleIds(ctx.ids).slice(0, 12);
  const storedId = String(ctx.id || "").trim();
  const currency = Store.settings.currency || "ج.م";

  if (ids.length > 0) {
    if (ids.some((id) => !Store.books.some((b) => b.id === id))) {
      container.innerHTML = bundleSkeletonHtml();
    }
    const found = await Promise.all(ids.map((id) => ensureBookById(id).catch(() => null)));
    if (ctx.isStale?.()) return;
    const books = found.filter(Boolean);

    if (books.length === 0) {
      updateSeoMeta({
        title: `باكج كتب | ${Store.labels.siteName}`,
        description: `باكجات وعروض ${Store.labels.siteName}.`,
        canonicalUrl: `${SITE_ORIGIN}/${autoBundlePageHref(ids)}`
      });
      container.innerHTML = bundleNotFoundHtml();
      refreshIcons(container);
      return;
    }

    const titles = books.map((b) => b.title).filter(Boolean);
    updateSeoMeta({
      title: `باكج كتب: ${titles.join(" + ")} | ${Store.labels.siteName}`,
      description: `باكج يضم ${titles.join("، ")} من ${Store.labels.siteName}.`,
      image: books.find((b) => b.coverUrl)?.coverUrl || Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon.svg",
      canonicalUrl: `${SITE_ORIGIN}/${autoBundlePageHref(ids)}`
    });

    container.innerHTML = `
      <div class="section-header" style="margin-bottom:0;">
        <h1 class="section-title">
          <i data-lucide="gift" class="icon-wiggle"></i>
          <span>باكج كتب</span>
        </h1>
        <span class="badge badge-brand tabular-nums">
          <i data-lucide="package"></i>
          <span>${books.length} كتب</span>
        </span>
        <a class="btn btn-ghost btn-sm" href="${escapeHtml(saadOpenInAppUrl(saadAutoBundlePath(books.map((b) => b.id)), Store.settings.appLinks || {}, navigator.userAgent || ""))}">
          <i data-lucide="smartphone"></i>
          <span>افتح الباكج في SAAD</span>
        </a>
      </div>
      ${buildBookBundleCardHtml(books, { shared: true })}
      ${books.length < ids.length ? `<p class="text-muted" style="font-size:0.86rem;">بعض كتب الباكج لم تعد متاحة، والمعروض هو المتاح منها حالياً.</p>` : ""}
    `;
    bindBookBundleEvents(container);
    refreshIcons(container);
    return;
  }

  if (storedId) {
    if (!Store.bundlesLoaded) container.innerHTML = bundleSkeletonHtml();
    await ensureBundles();
    if (ctx.isStale?.()) return;
    const bnd = Store.bundles.find((x) => x.id === storedId);

    if (!bnd) {
      updateSeoMeta({
        title: `باكج كتب | ${Store.labels.siteName}`,
        description: `باكجات وعروض ${Store.labels.siteName}.`,
        canonicalUrl: `${SITE_ORIGIN}/${storedBundlePageHref(storedId)}`
      });
      container.innerHTML = bundleNotFoundHtml();
      refreshIcons(container);
      return;
    }

    const missingBookIds = (bnd.bookIds || []).filter(
      (id) => !Store.books.some((b) => b.id === id)
    );
    if (missingBookIds.length > 0) {
      await Promise.all(missingBookIds.map((id) => ensureBookById(id).catch(() => null)));
      if (ctx.isStale?.()) return;
    }

    updateSeoMeta({
      title: `${bnd.title} | ${Store.labels.siteName}`,
      description: bnd.description || `باكج «${bnd.title}» من ${Store.labels.siteName}.`,
      image: bnd.coverUrl || Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon.svg",
      canonicalUrl: `${SITE_ORIGIN}/${storedBundlePageHref(bnd.id)}`
    });

    container.innerHTML = `
      <div class="section-header" style="margin-bottom:0;">
        <h1 class="section-title">
          <i data-lucide="gift" class="icon-wiggle"></i>
          <span>تفاصيل الباكج</span>
        </h1>
        <span style="display:inline-flex;gap:8px;flex-wrap:wrap;">
          <a class="btn btn-ghost btn-sm" href="${escapeHtml(saadOpenInAppUrl(saadStoredBundlePath(bnd.id), Store.settings.appLinks || {}, navigator.userAgent || ""))}">
            <i data-lucide="smartphone"></i>
            <span>افتح الباكج في SAAD</span>
          </a>
          <a class="btn btn-ghost btn-sm" href="${escapeHtml(pageHref("offers"))}">
            <i data-lucide="arrow-right"></i>
            <span>كل العروض</span>
          </a>
        </span>
      </div>
      <div class="cards-grid">
        ${buildStoredBundleCardHtml(bnd, currency)}
      </div>
    `;
    bindStoredBundleEvents(container);
    bindBookCardEvents(container, ctx);
    refreshIcons(container);
    return;
  }

  container.innerHTML = bundleNotFoundHtml();
  refreshIcons(container);
}

/* ============================================================================
 * 1. العروض والباكجات المجمّعة
 * ========================================================================== */
export async function renderOffers(container, ctx) {
  if (!Store.bundlesLoaded) {
    container.innerHTML = `
      <div class="boot-skeleton" aria-hidden="true">
        <div class="skeleton-block" style="height:56px;"></div>
        <div class="cards-grid">
          <div class="skeleton-block skeleton-card"></div>
          <div class="skeleton-block skeleton-card"></div>
          <div class="skeleton-block skeleton-card"></div>
        </div>
      </div>
    `;
  }

  await ensureBundles();
  if (ctx.isStale?.()) return;

  const currency = Store.settings.currency || "ج.م";
  const discountedBooks = Store.books.filter(
    (b) => b.publishState !== "coming_soon" && b.publishState !== "preview_only" &&
      b.oldPaperPrice && Number(b.oldPaperPrice) > Number(b.paperPrice || 0)
  );

  updateSeoMeta({
    title: `${Store.labels.offersSection} | ${Store.labels.siteName}`,
    description: `أقوى عروض الباكجات والخصومات الحصرية من ${Store.labels.siteName}.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon.svg"
  });

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title">
        <i data-lucide="gift" class="icon-wiggle"></i>
        <span>${escapeHtml(Store.labels.offersSection)}</span>
      </h1>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <span class="badge badge-brand tabular-nums">
          <i data-lucide="package"></i>
          <span>${Store.bundles.length} باكج</span>
        </span>
        ${discountedBooks.length > 0 ? `
          <span class="badge badge-success tabular-nums">
            <i data-lucide="percent"></i>
            <span>${discountedBooks.length} كتاب بخصم</span>
          </span>
        ` : ""}
      </div>
    </div>

    <section>
      <div class="section-header">
        <h2 class="section-title">
          <i data-lucide="package" class="icon-float"></i>
          <span>باكجات التوفير (${Store.bundles.length})</span>
        </h2>
      </div>

      ${Store.bundles.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="gift"></i>
          <p>مفيش باكجات حالياً — ترقّب عروضنا الحلوة قريب.</p>
        </div>
      ` : `
        <div class="cards-grid">
          ${Store.bundles.map((bnd) => buildStoredBundleCardHtml(bnd, currency)).join("")}
        </div>
      `}
    </section>

    ${discountedBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="percent" class="icon-pulse"></i>
            <span>كتب عليها خصم (${discountedBooks.length})</span>
          </h2>
        </div>
        <div class="books-grid ${Store.viewMode === "shelf" ? "shelf-mode" : ""}">
          ${discountedBooks.map(buildBookCardHtml).join("")}
        </div>
      </section>
    ` : ""}

    <!-- إبراز عضوية الاشتراك كعرض توفير مؤسسي داخل صفحة العروض -->
    ${buildSubscriptionShowcaseHtml({
      eyebrow: "عرض القراءة غير المحدودة",
      headline: `وفّر أكثر مع اشتراك تطبيق «${escapeHtml(Store.labels.appName || "SAAD")}»`,
      ctaLabel: "اكتشف باقات الاشتراك"
    })}
  `;

  bindStoredBundleEvents(container);

  container.querySelectorAll("[data-go]").forEach((el) => {
    el.addEventListener("click", () => ctx.navigate(el.getAttribute("data-go")));
  });

  bindBookCardEvents(container, ctx);
  refreshIcons(container);
}

/* ============================================================================
 * 2. المعارض والفعاليات والمسابقات
 * ========================================================================== */
export async function renderEvents(container, ctx) {
  if (!Store.eventsLoaded) {
    container.innerHTML = `
      <div class="boot-skeleton" aria-hidden="true">
        <div class="skeleton-block" style="height:56px;"></div>
        <div class="skeleton-pills">
          <div class="skeleton-block skeleton-pill"></div>
          <div class="skeleton-block skeleton-pill"></div>
          <div class="skeleton-block skeleton-pill"></div>
        </div>
        <div class="cards-grid">
          <div class="skeleton-block skeleton-card"></div>
          <div class="skeleton-block skeleton-card"></div>
        </div>
      </div>
    `;
  }

  await ensureEvents();
  if (ctx.isStale?.()) return;

  updateSeoMeta({
    title: `${Store.labels.eventsSection} | ${Store.labels.siteName}`,
    description: `أحدث معارض الكتاب والندوات والمسابقات الأدبية في ${Store.labels.siteName}.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon.svg"
  });

  const filtered =
    activeEventFilter === "all"
      ? Store.events
      : Store.events.filter((e) => e.type === activeEventFilter);

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title">
        <i data-lucide="calendar-days" class="icon-float"></i>
        <span>${escapeHtml(Store.labels.eventsSection)}</span>
      </h1>
      <span class="badge badge-brand tabular-nums">
        <i data-lucide="sparkles"></i>
        <span>${filtered.length} فعالية</span>
      </span>
    </div>

    ${eventsContractsTabsHtml("events")}

    <div class="pills-strip" role="tablist" aria-label="تصنيف الفعاليات">
      ${Object.entries(EVENT_TYPE_META).map(([k, meta]) => `
        <button type="button" class="pill-btn ${activeEventFilter === k ? "active" : ""}" data-ev-flt="${k}" role="tab">
          <i data-lucide="${meta.icon}"></i>
          <span>${meta.label}</span>
        </button>
      `).join("")}
    </div>

    ${filtered.length === 0 ? `
      <div class="glass-card empty-state">
        <i data-lucide="calendar-x"></i>
        <p>مفيش فعاليات في القسم ده حالياً.</p>
      </div>
    ` : `
      <div class="cards-grid">
        ${filtered.map((ev) => {
          const meta = EVENT_TYPE_META[ev.type] || EVENT_TYPE_META.event;
          return `
            <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:11px;">
              ${ev.imageUrl ? `<img src="${escapeHtml(safeUrl(ev.imageUrl))}" style="width:100%;height:185px;object-fit:cover;border-radius:var(--r-media, 6px);" alt="${escapeHtml(ev.title)}" loading="lazy" decoding="async" />` : ""}

              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="badge badge-brand">
                  <i data-lucide="${meta.icon}"></i>
                  <span>${meta.label}</span>
                </span>
                ${ev.dateLabel ? `
                  <span class="badge badge-neutral">
                    <i data-lucide="calendar"></i>
                    <span>${escapeHtml(ev.dateLabel)}</span>
                  </span>
                ` : ""}
              </div>

              <h3 style="font-size:1.08rem;">${escapeHtml(ev.title)}</h3>
              ${ev.description ? `<p class="text-muted" style="font-size:0.86rem;line-height:1.75;">${escapeHtml(ev.description)}</p>` : ""}

              ${(ev.location || ev.boothNumber) ? `
                <div class="detail-meta-grid" style="padding:10px 12px;">
                  ${ev.location ? `
                    <div class="detail-meta-item">
                      <i data-lucide="map-pin"></i>
                      <div><small>المكان</small><strong>${escapeHtml(ev.location)}</strong></div>
                    </div>
                  ` : ""}
                  ${ev.boothNumber ? `
                    <div class="detail-meta-item">
                      <i data-lucide="store"></i>
                      <div><small>رقم الجناح</small><strong>${escapeHtml(ev.boothNumber)}</strong></div>
                    </div>
                  ` : ""}
                </div>
              ` : ""}

              ${ev.ctaUrl ? `
                <div style="margin-top:auto;padding-top:8px;">
                  <a href="${escapeHtml(safeUrl(ev.ctaUrl))}" target="_blank" rel="noopener" class="btn btn-primary btn-sm btn-block">
                    <i data-lucide="external-link"></i>
                    <span>${escapeHtml(ev.ctaText || "استعرض التفاصيل")}</span>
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
  if (!Store.distributorsLoaded) {
    container.innerHTML = `
      <div class="boot-skeleton" aria-hidden="true">
        <div class="skeleton-block" style="height:56px;"></div>
        <div class="cards-grid">
          <div class="skeleton-block skeleton-card"></div>
          <div class="skeleton-block skeleton-card"></div>
        </div>
      </div>
    `;
  }

  await ensureDistributors();
  if (ctx.isStale?.()) return;

  updateSeoMeta({
    title: `${Store.labels.distributionSection} | ${Store.labels.siteName}`,
    description: `اعرف فين تلاقي كتب ${Store.labels.siteName} في المكتبات ونقاط التوزيع المعتمدة في بلدك.`
  });

  const countries = Array.from(
    new Set(Store.distributors.map((d) => d.country).filter(Boolean))
  );
  if (activeCountryFilter !== "all" && !countries.includes(activeCountryFilter)) {
    activeCountryFilter = "all";
  }

  const list =
    activeCountryFilter === "all"
      ? Store.distributors
      : Store.distributors.filter((d) => d.country === activeCountryFilter);

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title">
        <i data-lucide="store" class="icon-float"></i>
        <span>${escapeHtml(Store.labels.distributionSection || "نقاط التوزيع والمكتبات")}</span>
      </h1>
      <span class="badge badge-brand tabular-nums">
        <i data-lucide="map-pin"></i>
        <span>${list.length} نقطة توزيع</span>
      </span>
    </div>

    ${countries.length > 0 ? `
      <div class="pills-strip" role="tablist" aria-label="تصفية حسب الدولة">
        <button type="button" class="pill-btn ${activeCountryFilter === "all" ? "active" : ""}" data-dp-country="all" role="tab">
          <i data-lucide="globe"></i>
          <span>كل الدول (${Store.distributors.length})</span>
        </button>
        ${countries.map((c) => `
          <button type="button" class="pill-btn ${activeCountryFilter === c ? "active" : ""}" data-dp-country="${escapeHtml(c)}" role="tab">
            <i data-lucide="map-pin"></i>
            <span>${escapeHtml(c)}</span>
          </button>
        `).join("")}
      </div>
    ` : ""}

    ${list.length === 0 ? `
      <div class="glass-card empty-state">
        <i data-lucide="map-pin"></i>
        <p>قريباً هنضيف نقاط التوزيع والمكتبات المعتمدة في مدينتك، وتقدر دايماً تطلب مباشرة من متجرنا ونوصّلك لحد الباب.</p>
      </div>
    ` : `
      <div class="cards-grid">
        ${list.map((dp) => `
          <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:11px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <div style="width:46px;height:46px;border-radius:14px;background:var(--brand-soft);color:var(--brand-text,#A3243A);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                <i data-lucide="store"></i>
              </div>
              <div style="min-width:0;">
                <h3 style="font-size:1.05rem;">${escapeHtml(dp.name)}</h3>
                <span class="badge badge-neutral" style="margin-top:4px;">
                  <i data-lucide="map-pin"></i>
                  <span>${escapeHtml(dp.country || "")}${dp.region ? ` • ${escapeHtml(dp.region)}` : ""}</span>
                </span>
              </div>
            </div>

            <div class="detail-meta-grid" style="padding:10px 12px;">
              ${dp.address ? `
                <div class="detail-meta-item" style="grid-column:1/-1;">
                  <i data-lucide="navigation"></i>
                  <div><small>العنوان</small><strong>${escapeHtml(dp.address)}</strong></div>
                </div>
              ` : ""}
              ${dp.phone ? `
                <div class="detail-meta-item" style="grid-column:1/-1;">
                  <i data-lucide="phone"></i>
                  <div style="flex:1;">
                    <small>رقم التواصل</small>
                    <div class="value-action-row">
                      <strong class="ltr-text">${escapeHtml(dp.phone)}</strong>
                      <button type="button" class="btn btn-ghost btn-sm" data-copy-dp-phone="${escapeHtml(dp.phone)}">
                        <i data-lucide="copy"></i>
                        <span>نسخ</span>
                      </button>
                    </div>
                  </div>
                </div>
              ` : ""}
            </div>

            ${dp.mapsUrl ? `
              <div style="margin-top:auto;padding-top:6px;">
                <a href="${escapeHtml(safeUrl(dp.mapsUrl))}" target="_blank" rel="noopener" class="btn btn-primary btn-sm btn-block">
                  <i data-lucide="map-pin"></i>
                  <span>افتح الموقع على خرائط جوجل</span>
                  <i data-lucide="external-link"></i>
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

  container.querySelectorAll("[data-copy-dp-phone]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const phone = btn.getAttribute("data-copy-dp-phone");
      try {
        if (!navigator.clipboard?.writeText) throw new Error("unavailable");
        await navigator.clipboard.writeText(phone);
        triggerActionBurst(btn, "#16A34A");
        showToast("تم نسخ رقم المكتبة.", "success", 2200);
      } catch (_) {
        showToast("تعذر النسخ التلقائي. انسخ رقم المكتبة يدوياً.", "warning", 3000);
      }
    });
  });

  refreshIcons(container);
}
