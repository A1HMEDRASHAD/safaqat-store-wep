import {
  Store,
  feature,
  ensureContracts,
  ensureContractById,
  ensureBookById,
  ensureAuthorById
} from "../core/store.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  formatDateArabic,
  updateSeoMeta,
  showToast
} from "../core/ui.js";
import { bookHref, authorHref, contractHref, contractsHref, eventsHref } from "../core/links.js";
import { authorAvatarSrc } from "../core/author-avatar.js";

const TYPE_META = {
  new_book: { label: "تعاقد كتاب جديد", icon: "book-plus" },
  new_author: { label: "انضمام مؤلف", icon: "feather" },
  series: { label: "سلسلة جديدة", icon: "library" },
  renewal: { label: "تجديد تعاقد", icon: "refresh-cw" },
  other: { label: "إعلان تعاقد", icon: "file-signature" }
};

function contractDate(c) {
  const raw = c.announcedAt || c.publishedAt || c.createdAt;
  if (!raw) return "";
  const date = raw?.seconds ? new Date(raw.seconds * 1000) : new Date(raw);
  return Number.isNaN(date.getTime()) ? "" : formatDateArabic(date);
}

function linkedChipsHtml(c) {
  const chips = [];
  if (c.authorId) {
    chips.push(`<a class="contract-chip" href="${escapeHtml(authorHref(c.authorId))}"><i data-lucide="feather"></i><span>${escapeHtml(c.authorName || "صفحة المؤلف")}</span></a>`);
  } else if (c.authorName) {
    chips.push(`<span class="contract-chip"><i data-lucide="feather"></i><span>${escapeHtml(c.authorName)}</span></span>`);
  }
  if (c.bookId) {
    chips.push(`<a class="contract-chip" href="${escapeHtml(bookHref(c.bookId))}"><i data-lucide="book-open"></i><span>${escapeHtml(c.bookTitle || c.upcomingTitle || "صفحة الكتاب")}</span></a>`);
  } else if (c.upcomingTitle) {
    chips.push(`<span class="contract-chip"><i data-lucide="book-clock"></i><span>${escapeHtml(c.upcomingTitle)}</span></span>`);
  }
  return chips.length ? `<div class="contract-chips">${chips.join("")}</div>` : "";
}

/** بطاقة تعاقد زجاجية فاخرة: صورة بإطار شفاف، شارة نوع، تاريخ، وروابط حقيقية. */
export function buildContractCardHtml(c) {
  const meta = TYPE_META[c.type] || TYPE_META.other;
  const img = safeUrl(c.imageUrl);
  const date = contractDate(c);
  return `
    <article class="glass-card contract-card">
      <a class="contract-card-media glass-frame" href="${escapeHtml(contractHref(c.id))}" aria-label="${escapeHtml(c.title || "تعاقد")}">
        ${img
          ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(c.imageAlt || c.title || "")}" loading="lazy" decoding="async" />`
          : `<span class="contract-card-placeholder"><i data-lucide="file-signature"></i></span>`}
        <span class="contract-card-badges">
          <span class="badge badge-solid"><i data-lucide="${meta.icon}"></i><span>${meta.label}</span></span>
          ${c.pinned ? `<span class="badge badge-vip"><i data-lucide="pin"></i><span>مثبّت</span></span>` : ""}
        </span>
      </a>
      <div class="contract-card-body">
        ${date ? `<small class="contract-date"><i data-lucide="calendar"></i><span>${escapeHtml(date)}</span></small>` : ""}
        <h3 class="contract-card-title"><a href="${escapeHtml(contractHref(c.id))}">${escapeHtml(c.title || "")}</a></h3>
        ${c.summary ? `<p class="contract-card-summary">${escapeHtml(c.summary)}</p>` : ""}
        ${linkedChipsHtml(c)}
        <a class="btn btn-ghost btn-sm contract-card-cta" href="${escapeHtml(contractHref(c.id))}">
          <span>اقرأ إعلان التعاقد كاملاً</span><i data-lucide="arrow-left"></i>
        </a>
      </div>
    </article>
  `;
}

/** حبة تبويب ثانوية داخل الفعاليات: المعارض والفعاليات | تعاقدات الدار. */
export function eventsContractsTabsHtml(active) {
  if (!feature("contracts.tab")) return "";
  return `
    <nav class="pills-strip" aria-label="الفعاليات والتعاقدات">
      <a class="pill-btn ${active === "events" ? "active" : ""}" href="${escapeHtml(eventsHref())}">
        <i data-lucide="calendar-days"></i><span>المعارض والفعاليات</span>
      </a>
      <a class="pill-btn ${active === "contracts" ? "active" : ""}" href="${escapeHtml(contractsHref())}">
        <i data-lucide="file-signature"></i><span>تعاقدات الدار</span>
      </a>
    </nav>
  `;
}

export async function renderList(container, ctx) {
  container.innerHTML = `<div class="boot-skeleton" aria-hidden="true"><div class="skeleton-block" style="height:56px;"></div><div class="cards-grid"><div class="skeleton-block skeleton-card"></div><div class="skeleton-block skeleton-card"></div></div></div>`;
  const contracts = await ensureContracts();
  if (ctx.isStale?.()) return;

  updateSeoMeta({
    title: `تعاقدات الدار | ${Store.labels.siteName}`,
    description: `أحدث تعاقدات ${Store.labels.siteName} مع المؤلفين وإصداراتها القادمة.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon.svg",
    canonicalUrl: `${window.location.origin}${window.location.pathname}?p=contracts`
  });

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title"><i data-lucide="file-signature" class="icon-float"></i><span>تعاقدات الدار</span></h1>
      <span class="badge badge-brand tabular-nums"><i data-lucide="sparkles"></i><span>${contracts.length} تعاقد</span></span>
    </div>
    ${eventsContractsTabsHtml("contracts")}
    ${contracts.length === 0 ? `
      <div class="glass-card empty-state">
        <i data-lucide="file-signature"></i>
        <p>لسّه ما أعلنّاش عن تعاقدات جديدة — ترقّب إعلانات الدار قريباً.</p>
      </div>
    ` : `<div class="cards-grid contracts-grid">${contracts.map(buildContractCardHtml).join("")}</div>`}
  `;
  refreshIcons(container);
}

export async function renderDetail(container, ctx) {
  container.innerHTML = `<div class="boot-skeleton" aria-hidden="true"><div class="skeleton-block" style="height:320px;"></div><div class="skeleton-block skeleton-card"></div></div>`;
  const contract = await ensureContractById(ctx.id);
  if (ctx.isStale?.()) return;

  if (!contract) {
    updateSeoMeta({ title: `تعاقد غير موجود | ${Store.labels.siteName}`, robots: "noindex, follow" });
    container.innerHTML = `
      <div class="glass-card empty-state">
        <i data-lucide="file-x"></i>
        <p>ملقيناش إعلان التعاقد ده.</p>
        <a class="btn btn-primary" style="margin-top:12px;" href="${escapeHtml(contractsHref())}"><i data-lucide="arrow-right"></i><span>كل التعاقدات</span></a>
      </div>`;
    refreshIcons(container);
    return;
  }

  const [book, author, all] = await Promise.all([
    contract.bookId ? ensureBookById(contract.bookId).catch(() => null) : null,
    contract.authorId ? ensureAuthorById(contract.authorId).catch(() => null) : null,
    ensureContracts().catch(() => [])
  ]);
  if (ctx.isStale?.()) return;

  const meta = TYPE_META[contract.type] || TYPE_META.other;
  const img = safeUrl(contract.imageUrl);
  const date = contractDate(contract);
  const canonicalUrl = `${window.location.origin}${window.location.pathname}?p=contract&id=${encodeURIComponent(contract.id)}`;
  const others = (all || []).filter((c) => c.id !== contract.id && contract.authorId && c.authorId === contract.authorId).slice(0, 3);
  const ctaUrl = safeUrl(contract.ctaUrl);

  updateSeoMeta({
    title: contract.seoTitle || `${contract.title} | تعاقدات ${Store.labels.siteName}`,
    description: (contract.seoDescription || contract.summary || contract.title || "").slice(0, 155),
    image: img || Store.branding.ogImageUrl || "./assets/icon.svg",
    ogType: "article",
    canonicalUrl,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: contract.title,
      description: contract.summary || undefined,
      image: img ? [img] : undefined,
      datePublished: contract.announcedAt?.seconds
        ? new Date(contract.announcedAt.seconds * 1000).toISOString()
        : undefined,
      author: contract.authorName ? { "@type": "Person", name: contract.authorName } : undefined,
      publisher: { "@type": "Organization", name: Store.labels.siteName },
      mainEntityOfPage: canonicalUrl
    }
  });

  container.innerHTML = `
    ${eventsContractsTabsHtml("contracts")}
    <article class="glass-card contract-detail">
      ${img ? `<div class="contract-detail-media glass-frame"><img src="${escapeHtml(img)}" alt="${escapeHtml(contract.imageAlt || contract.title || "")}" /></div>` : ""}
      <div class="contract-detail-body">
        <div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center;">
          <span class="badge badge-solid"><i data-lucide="${meta.icon}"></i><span>${meta.label}</span></span>
          ${contract.pinned ? `<span class="badge badge-vip"><i data-lucide="pin"></i><span>مثبّت</span></span>` : ""}
          ${date ? `<span class="badge badge-neutral"><i data-lucide="calendar"></i><span>${escapeHtml(date)}</span></span>` : ""}
        </div>
        <h1 class="contract-detail-title">${escapeHtml(contract.title || "")}</h1>
        ${contract.summary ? `<p class="contract-detail-summary">${escapeHtml(contract.summary)}</p>` : ""}
        ${linkedChipsHtml(contract)}
        ${contract.body ? `<div class="contract-detail-text">${escapeHtml(contract.body)}</div>` : ""}
        ${(contract.tags || []).length ? `<div class="contract-chips">${contract.tags.map((t) => `<span class="contract-chip"><i data-lucide="hash"></i><span>${escapeHtml(t)}</span></span>`).join("")}</div>` : ""}
        <div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:6px;">
          ${ctaUrl ? `<a class="btn btn-primary" href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener"><span>${escapeHtml(contract.ctaText || "استعرض التفاصيل")}</span><i data-lucide="external-link"></i></a>` : ""}
          <button type="button" class="btn btn-ghost" id="btn-share-contract"><i data-lucide="share-2"></i><span>شارك الإعلان</span></button>
          <a class="btn btn-ghost" href="${escapeHtml(contractsHref())}"><i data-lucide="arrow-right"></i><span>كل التعاقدات</span></a>
        </div>
      </div>
    </article>

    ${(book || author) ? `
      <section>
        <div class="section-header"><h2 class="section-title"><i data-lucide="link-2"></i><span>مرتبط بهذا التعاقد</span></h2></div>
        <div class="cards-grid">
          ${author ? `
            <a class="glass-card section-card contract-linked-card" href="${escapeHtml(authorHref(author.id))}">
              <span class="glass-frame contract-linked-avatar"><img src="${escapeHtml(authorAvatarSrc(author))}" alt="${escapeHtml(author.name || "")}" loading="lazy" decoding="async" width="56" height="56" /></span>
              <span><small class="text-muted">المؤلف</small><strong>${escapeHtml(author.name || contract.authorName || "")}</strong></span>
              <i data-lucide="arrow-left"></i>
            </a>` : ""}
          ${book ? `
            <a class="glass-card section-card contract-linked-card" href="${escapeHtml(bookHref(book.id))}">
              ${book.coverUrl ? `<span class="glass-frame contract-linked-cover"><img src="${escapeHtml(safeUrl(book.coverUrl))}" alt="${escapeHtml(book.title || "")}" loading="lazy" decoding="async" width="48" height="68" /></span>` : `<span class="contract-linked-icon"><i data-lucide="book-open"></i></span>`}
              <span><small class="text-muted">الكتاب</small><strong>${escapeHtml(book.title || contract.bookTitle || "")}</strong></span>
              <i data-lucide="arrow-left"></i>
            </a>` : ""}
        </div>
      </section>` : ""}

    ${others.length ? `
      <section>
        <div class="section-header"><h2 class="section-title"><i data-lucide="file-signature"></i><span>تعاقدات أخرى لنفس المؤلف</span></h2></div>
        <div class="cards-grid contracts-grid">${others.map(buildContractCardHtml).join("")}</div>
      </section>` : ""}
  `;

  container.querySelector("#btn-share-contract")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.busy === "1") return;
    btn.dataset.busy = "1";
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    const shareData = { title: contract.title, text: contract.summary || contract.title, url: canonicalUrl };
    try {
      if (navigator.share) await navigator.share(shareData);
      else {
        if (!navigator.clipboard?.writeText) throw new Error("unavailable");
        await navigator.clipboard.writeText(canonicalUrl);
        showToast("اتنسخ رابط إعلان التعاقد.", "success", 2200);
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        try {
          if (!navigator.clipboard?.writeText) throw new Error("unavailable");
          await navigator.clipboard.writeText(canonicalUrl);
          showToast("اتنسخ رابط إعلان التعاقد.", "success", 2200);
        } catch (_) {
          showToast("تعذر مشاركة أو نسخ رابط التعاقد تلقائياً.", "warning", 3000);
        }
      }
    } finally {
      delete btn.dataset.busy;
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
    }
  });
  refreshIcons(container);
}
