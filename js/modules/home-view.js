import { Store, addToCart, toggleFavoriteBook } from "../core/store.js";
import { getRecommendedBooks } from "../core/recommendations.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  formatCurrency,
  updateSeoMeta
} from "../core/ui.js";

/**
 * مكوّن بطاقة الكتاب الموحد (يُستخدم في الرئيسية والمكتبة والمؤلف والكتب المشابهة)
 */
export function buildBookCardHtml(book) {
  const currency = Store.settings.currency || "ر.س";
  const isFav = Store.favorites.has(book.id);
  const canBuyPaper =
    Store.settings.visibility?.paperBooks !== false &&
    (book.availability === "both" || book.availability === "paper_only" || !book.availability) &&
    Number(book.paperStock ?? 1) > 0;

  const isEbookOnly = book.availability === "ebook_only" || book.availability === "paper_out_of_stock";
  const hasDiscount = book.oldPaperPrice && Number(book.oldPaperPrice) > Number(book.paperPrice || 0);
  const discountPct = hasDiscount
    ? Math.round(((book.oldPaperPrice - book.paperPrice) / book.oldPaperPrice) * 100)
    : 0;

  return `
    <article class="glass-card book-card" data-open-book="${escapeHtml(book.id)}">
      <div class="book-cover-wrap">
        ${book.coverUrl
          ? `<img class="book-cover-img" src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" loading="lazy" />`
          : `<div class="book-cover-placeholder"><i data-lucide="book-open"></i></div>`
        }

        <div class="book-card-badges">
          ${hasDiscount ? `<span class="badge badge-danger">-${discountPct}%</span>` : ""}
          ${book.isFeatured ? `<span class="badge badge-solid">مختار</span>` : ""}
          ${isEbookOnly && Store.settings.visibility?.ebooks !== false
            ? `<span class="badge badge-brand">تطبيق ${escapeHtml(Store.labels.appName || "ص")}</span>`
            : ""
          }
        </div>

        <button
          type="button"
          class="icon-only-btn book-card-fav ${isFav ? "active" : ""}"
          data-fav-book="${escapeHtml(book.id)}"
          aria-label="المفضلة"
        >
          <i data-lucide="heart"></i>
        </button>
      </div>

      <div class="book-card-body">
        <h3 class="book-card-title">${escapeHtml(book.title)}</h3>
        <div class="book-card-author">${escapeHtml(book.authorName || "")}</div>

        ${Number(book.ratingCount || 0) > 0 ? `
          <div class="stars-row" style="font-size:0.78rem;color:var(--text-secondary);">
            <i data-lucide="star" style="color:var(--star-gold);fill:var(--star-gold);"></i>
            <strong>${Number(book.ratingAvg || 0).toFixed(1)}</strong>
            <span>(${book.ratingCount})</span>
          </div>
        ` : ""}

        <div class="book-card-footer">
          <div>
            ${canBuyPaper ? `
              <span class="price-tag">${formatCurrency(book.paperPrice || 0, currency)}</span>
              ${hasDiscount ? `<span class="price-old">${formatCurrency(book.oldPaperPrice, currency)}</span>` : ""}
            ` : `
              <span class="badge badge-neutral">رقمي في ${escapeHtml(Store.labels.appName || "ص")}</span>
            `}
          </div>

          ${canBuyPaper ? `
            <button
              type="button"
              class="icon-only-btn"
              data-quick-cart="${escapeHtml(book.id)}"
              aria-label="إضافة للسلة"
            >
              <i data-lucide="shopping-bag"></i>
            </button>
          ` : `
            <button
              type="button"
              class="icon-only-btn"
              data-open-book="${escapeHtml(book.id)}"
              aria-label="عرض الكتاب"
            >
              <i data-lucide="smartphone"></i>
            </button>
          `}
        </div>
      </div>
    </article>
  `;
}

/**
 * ربط تفاعلات بطاقات الكتب (فتح التفاصيل، المفضلة، الإضافة السريعة للسلة)
 */
export function bindBookCardEvents(root, { navigate, promptLogin }) {
  root.querySelectorAll("[data-open-book]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-fav-book]") || e.target.closest("[data-quick-cart]")) return;
      navigate(`book/${el.getAttribute("data-open-book")}`);
    });
  });

  root.querySelectorAll("[data-fav-book]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = btn.getAttribute("data-fav-book");
      const res = await toggleFavoriteBook(id);
      if (res.requiresLogin) {
        promptLogin("سجّل دخولك لحفظ الكتب في مفضلتك السحابية.");
        return;
      }
      btn.classList.toggle("active", res.added);
      showToast(res.added ? "أُضيف الكتاب إلى المفضلة." : "أُزيل الكتاب من المفضلة.", "info");
    });
  });

  root.querySelectorAll("[data-quick-cart]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = btn.getAttribute("data-quick-cart");
      const book = Store.books.find((b) => b.id === id);
      if (!book) return;
      await addToCart({
        id: book.id,
        type: "book",
        title: book.title,
        unitPrice: book.paperPrice || 0,
        image: book.coverUrl || "",
        qty: 1
      });
      showToast(`أُضيف «${book.title}» إلى سلتك.`, "success");
    });
  });
}

export async function render(container, ctx) {
  const { navigate } = ctx;
  const vis = Store.settings.visibility || {};
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const appName = Store.labels.appName || "ص";
  const currency = Store.settings.currency || "ر.س";

  updateSeoMeta({
    title: siteName,
    description: `${siteName} — متجر الإصدارات الورقية وبوابة القراءة الرقمية عبر تطبيق ${appName}.`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BookStore",
      name: siteName,
      url: window.location.origin,
      inLanguage: "ar"
    }
  });

  const recommended = getRecommendedBooks(8);
  const latestBooks = Store.books.slice(0, 8);
  const heroCovers = recommended.filter((b) => b.coverUrl).slice(0, 3);
  const topAuthors = Store.authors.slice(0, 6);
  const featuredBundles = Store.bundles.slice(0, 3);
  const featuredEvents = Store.events.slice(0, 3);

  container.innerHTML = `
    <!-- بطاقة الترحيب والعرض الحي لأبرز الإصدارات -->
    <section class="glass-card hero-card">
      <div class="hero-grid">
        <div>
          <div class="hero-badge">
            <i data-lucide="sparkles"></i>
            <span>${escapeHtml(siteName)}</span>
          </div>
          <h1 class="hero-title">الكتاب الورقي إلى باب بيتك، والرقمي في تطبيق «${escapeHtml(appName)}»</h1>
          <p class="hero-subtitle">
            تصفّح أحدث الروايات والإصدارات الفاخرة، اطلب نسختك الورقية بسهولة عبر الفاتورة الفورية، أو استمتع بالقراءة الرقمية السلسة داخل تطبيقنا.
          </p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" data-go="catalog">
              <i data-lucide="book-open"></i>
              <span>تصفّح ${escapeHtml(Store.labels.booksSection)}</span>
            </button>
            ${vis.offers !== false && Store.bundles.length > 0 ? `
              <button type="button" class="btn btn-ghost" data-go="offers">
                <i data-lucide="tag"></i>
                <span>${escapeHtml(Store.labels.offersSection)}</span>
              </button>
            ` : ""}
          </div>
        </div>

        ${heroCovers.length > 0 ? `
          <div class="hero-showcase">
            ${heroCovers.map((b) => `
              <img
                class="hero-float-cover"
                src="${escapeHtml(b.coverUrl)}"
                alt="${escapeHtml(b.title)}"
                data-open-book="${escapeHtml(b.id)}"
                style="cursor:pointer;"
              />
            `).join("")}
          </div>
        ` : ""}
      </div>
    </section>

    <!-- مختارات الخوارزمية الذكية -->
    <section>
      <div class="section-header">
        <h2 class="section-title">
          <i data-lucide="flame"></i>
          <span>مختارات تناسب ذوقك</span>
        </h2>
        <button type="button" class="icon-only-btn" data-go="catalog" aria-label="عرض الكل">
          <i data-lucide="arrow-left"></i>
        </button>
      </div>

      ${recommended.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="book-open"></i>
          <p>قريباً ستتألق إصدارات الدار هنا.</p>
        </div>
      ` : `
        <div class="books-grid">
          ${recommended.map(buildBookCardHtml).join("")}
        </div>
      `}
    </section>

    <!-- أحدث الإصدارات -->
    ${latestBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="clock"></i>
            <span>أحدث الإصدارات</span>
          </h2>
          <button type="button" class="icon-only-btn" data-go="catalog" aria-label="المكتبة الكاملة">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
        <div class="books-grid">
          ${latestBooks.map(buildBookCardHtml).join("")}
        </div>
      </section>
    ` : ""}

    <!-- لمحة من العروض والباكجات -->
    ${vis.offers !== false && featuredBundles.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="gift"></i>
            <span>${escapeHtml(Store.labels.offersSection)}</span>
          </h2>
          <button type="button" class="icon-only-btn" data-go="offers" aria-label="كل العروض">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
        <div class="cards-grid">
          ${featuredBundles.map((bnd) => `
            <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;cursor:pointer;" data-go="offers">
              ${bnd.coverUrl ? `<img src="${escapeHtml(bnd.coverUrl)}" style="width:100%;height:155px;object-fit:cover;border-radius:14px;" alt="${escapeHtml(bnd.title)}" />` : ""}
              <span class="badge badge-brand" style="width:fit-content;">باكج موفّر</span>
              <h3>${escapeHtml(bnd.title)}</h3>
              <p class="text-muted" style="font-size:0.86rem;">${escapeHtml((bnd.description || "").slice(0, 95))}</p>
              <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;">
                <div>
                  <span class="price-tag">${formatCurrency(bnd.bundlePrice || 0, currency)}</span>
                  ${bnd.originalTotalPrice > bnd.bundlePrice
                    ? `<span class="price-old">${formatCurrency(bnd.originalTotalPrice, currency)}</span>`
                    : ""
                  }
                </div>
                <span class="badge badge-neutral">${(bnd.bookIds || []).length} كتب</span>
              </div>
            </article>
          `).join("")}
        </div>
      </section>
    ` : ""}

    <!-- المؤلفون والكتّاب -->
    ${vis.authors !== false && topAuthors.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="feather"></i>
            <span>${escapeHtml(Store.labels.authorsSection)}</span>
          </h2>
          <button type="button" class="icon-only-btn" data-go="authors" aria-label="جميع المؤلفين">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
        <div class="cards-grid">
          ${topAuthors.map((a) => `
            <article class="glass-card section-card" style="display:flex;align-items:center;gap:14px;cursor:pointer;" data-open-author="${escapeHtml(a.id)}">
              ${a.avatarUrl
                ? `<img src="${escapeHtml(a.avatarUrl)}" style="width:58px;height:58px;border-radius:50%;object-fit:cover;flex-shrink:0;" alt="${escapeHtml(a.name)}" />`
                : `<div style="width:58px;height:58px;border-radius:50%;background:var(--brand-soft);color:var(--brand-600);font-weight:800;font-size:1.3rem;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${escapeHtml((a.name || "م").charAt(0))}</div>`
              }
              <div style="min-width:0;">
                <h3 style="font-size:1rem;">${escapeHtml(a.name)}</h3>
                <p class="text-muted" style="font-size:0.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(a.bio || "مؤلف لدى الدار")}
                </p>
              </div>
            </article>
          `).join("")}
        </div>
      </section>
    ` : ""}

    <!-- أحدث المعارض والفعاليات -->
    ${vis.events !== false && featuredEvents.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="calendar-days"></i>
            <span>${escapeHtml(Store.labels.eventsSection)}</span>
          </h2>
          <button type="button" class="icon-only-btn" data-go="events" aria-label="كل الفعاليات">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
        <div class="cards-grid">
          ${featuredEvents.map((ev) => `
            <article class="glass-card section-card" style="cursor:pointer;" data-go="events">
              ${ev.imageUrl ? `<img src="${escapeHtml(ev.imageUrl)}" style="width:100%;height:140px;object-fit:cover;border-radius:14px;margin-bottom:10px;" alt="" />` : ""}
              <span class="badge badge-brand">${escapeHtml(ev.dateLabel || "فعالية قادمة")}</span>
              <h3 style="margin-top:8px;">${escapeHtml(ev.title)}</h3>
              <p class="text-muted" style="font-size:0.84rem;margin-top:4px;">${escapeHtml(ev.location || "")} ${ev.boothNumber ? `• ${escapeHtml(ev.boothNumber)}` : ""}</p>
            </article>
          `).join("")}
        </div>
      </section>
    ` : ""}
  `;

  bindBookCardEvents(container, ctx);

  container.querySelectorAll("[data-go]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.getAttribute("data-go")));
  });

  container.querySelectorAll("[data-open-author]").forEach((el) => {
    el.addEventListener("click", () => navigate(`author/${el.getAttribute("data-open-author")}`));
  });

  refreshIcons(container);
}
