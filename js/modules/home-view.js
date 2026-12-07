import {
  Store,
  addToCart,
  toggleFavoriteBook,
  setBooksViewMode,
  isVipSubscriber,
  isAuthorVerified,
  ensureBundles,
  ensureEvents,
  ensureDistributors
} from "../core/store.js";
import { getRecommendedBooks } from "../core/recommendations.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  formatCurrency,
  updateSeoMeta,
  verifiedBadgeHtml,
  build3DBookHtml,
  bind3DBookInteractions,
  build3DAppCubeHtml,
  bind3DAppCubeInteractions
} from "../core/ui.js";

/**
 * بطاقة الكتاب الموحدة (بطاقة خصم متحركة + الشارة القرمزية + زر السلة الاحترافي)
 */
export function buildBookCardHtml(book) {
  const currency = Store.settings.currency || "ر.س";
  const isFav = Store.favorites.has(book.id);
  const canBuyPaper =
    Store.settings.visibility?.paperBooks !== false &&
    (book.availability === "both" || book.availability === "paper_only" || !book.availability) &&
    Number(book.paperStock ?? 1) > 0;

  const hasDiscount = book.oldPaperPrice && Number(book.oldPaperPrice) > Number(book.paperPrice || 0);
  const discountPct = hasDiscount
    ? Math.round(((book.oldPaperPrice - book.paperPrice) / book.oldPaperPrice) * 100)
    : 0;
  const authorVerified = isAuthorVerified(book.authorId) || isAuthorVerified(book.authorEmail);

  return `
    <article class="glass-card book-card" data-open-book="${escapeHtml(book.id)}">
      <div class="book-cover-wrap">
        ${book.coverUrl
          ? `<img class="book-cover-img" src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" loading="lazy" />`
          : `<div class="book-cover-placeholder"><i data-lucide="book-open"></i></div>`
        }

        <div class="book-card-badges">
          ${hasDiscount ? `
            <span class="discount-ribbon-anim">
              <i data-lucide="sparkles" style="width:12px;height:12px;"></i>
              <span>خصم ${discountPct}%</span>
            </span>
          ` : ""}
          ${book.isFeatured ? `<span class="badge badge-solid">مختار</span>` : ""}
          ${book.isFree ? `<span class="badge badge-success">مجاني</span>` : ""}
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
        <div class="book-card-author">
          <span>${escapeHtml(book.authorName || "")}</span>
          ${authorVerified ? verifiedBadgeHtml() : ""}
        </div>

        ${Number(book.ratingCount || 0) > 0 ? `
          <div class="stars-row" style="font-size:0.76rem;color:var(--text-secondary);">
            <i data-lucide="star" style="fill:var(--star-gold);"></i>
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
              <span class="badge badge-brand">في تطبيق ${escapeHtml(Store.labels.appName || "ص")}</span>
            `}
          </div>

          ${canBuyPaper ? `
            <button
              type="button"
              class="cart-add-pill"
              data-quick-cart="${escapeHtml(book.id)}"
              aria-label="أضف للسلة"
            >
              <i data-lucide="shopping-bag"></i>
            </button>
          ` : `
            <button
              type="button"
              class="icon-only-btn"
              data-open-book="${escapeHtml(book.id)}"
              aria-label="افتح الكتاب"
            >
              <i data-lucide="smartphone"></i>
            </button>
          `}
        </div>
      </div>
    </article>
  `;
}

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
      const res = await toggleFavoriteBook(btn.getAttribute("data-fav-book"));
      if (res.requiresLogin) return promptLogin("سجّل دخولك عشان تحفظ الكتب في مفضلتك وترجع لها في أي وقت.");
      btn.classList.toggle("active", res.added);
      showToast(res.added ? "اتحفظ في المفضلة!" : "اتشال من المفضلة.", "info");
    });
  });

  root.querySelectorAll("[data-quick-cart]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const book = Store.books.find((b) => b.id === btn.getAttribute("data-quick-cart"));
      if (!book) return;
      await addToCart({
        id: book.id,
        type: "book",
        title: book.title,
        unitPrice: book.paperPrice || 0,
        image: book.coverUrl || "",
        qty: 1
      });
      showToast(`ضفنا «${book.title}» لسلتك!`, "success");
    });
  });
}

export function buildViewModeSwitcherHtml() {
  const m = Store.viewMode;
  return `
    <div style="display:flex;align-items:center;gap:6px;">
      <button type="button" class="icon-only-btn ${m === "shelf" ? "active" : ""}" data-set-vmode="shelf" aria-label="عرض الرفوف" title="رفوف">
        <i data-lucide="library"></i>
      </button>
      <button type="button" class="icon-only-btn ${m === "grid" ? "active" : ""}" data-set-vmode="grid" aria-label="عرض شبكي" title="شبكي">
        <i data-lucide="layout-grid"></i>
      </button>
      <button type="button" class="icon-only-btn ${m === "list" ? "active" : ""}" data-set-vmode="list" aria-label="عرض أفقي" title="أفقي">
        <i data-lucide="list"></i>
      </button>
    </div>
  `;
}

export async function render(container, ctx) {
  const { navigate } = ctx;
  const vis = Store.settings.visibility || {};
  const b = Store.branding;
  const hero = b.hero || {};
  const promo = b.appPromo || {};
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const appName = Store.labels.appName || "ص";

  updateSeoMeta({
    title: siteName,
    description: hero.subtitle || `${siteName} — متجر الإصدارات الورقية وبوابة القراءة الرقمية.`,
    image: b.ogImageUrl || b.logoUrl || "./assets/icon-512.png",
    ogType: "website",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BookStore",
      name: siteName,
      url: window.location.origin,
      inLanguage: "ar"
    }
  });

  // تحميل خفيف للعروض والفعاليات بالخلفية
  Promise.all([ensureBundles(), ensureEvents(), ensureDistributors()]).catch(() => {});

  const recommended = getRecommendedBooks(8);
  const spotlightBook = recommended.find((bk) => bk.isFeatured) || recommended[0] || null;
  const latestBooks = Store.books.slice(0, 8);
  const topAuthors = Store.authors.slice(0, 6);
  const vip = isVipSubscriber();
  const modeClass = Store.viewMode === "shelf" ? "shelf-mode" : Store.viewMode === "list" ? "list-mode" : "";
  const links = Store.settings.appLinks || {};
  const installHref = (links.googlePlayEnabled && links.googlePlayUrl) || links.directApkUrl || "";

  container.innerHTML = `
    <!-- شريط ترحيب متحرك خاص بالمشتركين VIP -->
    ${vip ? `
      <section class="glass-card section-card vip-shimmer-card" style="padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="badge badge-vip"><i data-lucide="crown" style="width:14px;height:14px;"></i> مشترك مميز</span>
          <strong style="font-size:0.94rem;">منوّرنا يا ${escapeHtml(Store.user?.displayName || "قارئنا")}! اشتراكك شغّال وبيفتح لك كل الكتب في تطبيق «${escapeHtml(appName)}».</strong>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" data-go="subscriptions">تفاصيل باقتك</button>
      </section>
    ` : ""}

    <!-- الواجهة العلوية: النص قابل للتعديل أو الإخفاء مع بقاء الكتاب البارز يدور 360° -->
    ${(hero.showText !== false || spotlightBook) ? `
      <section class="glass-card hero-card">
        <div class="hero-grid ${hero.showText === false ? "centered-only" : ""}">
          ${hero.showText !== false ? `
            <div>
              <div class="badge badge-brand" style="margin-bottom:10px;">
                <i data-lucide="sparkles" style="width:14px;height:14px;"></i>
                <span>${escapeHtml(hero.badge || siteName)}</span>
              </div>
              <h1 style="font-size:clamp(1.4rem,3vw,2.15rem);line-height:1.32;margin-bottom:10px;">
                ${escapeHtml(hero.title || `كتابك الورقي لحد باب بيتك، والرقمي في تطبيق ${appName}`)}
              </h1>
              <p class="text-muted" style="font-size:0.95rem;margin-bottom:18px;max-width:540px;">
                ${escapeHtml(hero.subtitle || "")}
              </p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary" data-go="catalog">
                  <i data-lucide="book-open"></i>
                  <span>لفّ في المكتبة</span>
                </button>
                ${Store.settings.siteSubscriptionSalesEnabled !== false && Store.packages.length > 0 ? `
                  <button type="button" class="btn btn-ghost" data-go="subscriptions">
                    <i data-lucide="crown"></i>
                    <span>${vip ? "رقّي باقتك" : `اشترك في تطبيق ${escapeHtml(appName)}`}</span>
                  </button>
                ` : ""}
              </div>
            </div>
          ` : ""}

          ${spotlightBook ? `
            <div style="cursor:pointer;" data-spotlight-open="${escapeHtml(spotlightBook.id)}">
              ${build3DBookHtml(spotlightBook, { compact: hero.showText !== false, showHint: true })}
              <div style="text-align:center;margin-top:8px;">
                <button type="button" class="link-btn" style="color:var(--brand-600);font-weight:700;" data-open-book="${escapeHtml(spotlightBook.id)}">
                  ${escapeHtml(spotlightBook.title)} — افتح التفاصيل
                </button>
              </div>
            </div>
          ` : ""}
        </div>
      </section>
    ` : ""}

    <!-- شريط الأقسام المتحرك يمين/يسار (من أقسامك المنشأة فقط) -->
    ${Store.categories.length > 0 ? `
      <div class="pills-strip">
        <button type="button" class="pill-btn active" data-go="catalog">كل الكتب</button>
        ${Store.categories.map((c) => `
          <button type="button" class="pill-btn" data-go-cat="${escapeHtml(c.id)}">${escapeHtml(c.name)}</button>
        `).join("")}
      </div>
    ` : ""}

    <!-- مختارات تناسب ذوقك مع محوّل الرفوف / الشبكي / الأفقي -->
    <section>
      <div class="section-header">
        <h2 class="section-title">
          <i data-lucide="flame"></i>
          <span>مختارات على ذوقك</span>
        </h2>
        <div style="display:flex;align-items:center;gap:8px;">
          ${buildViewModeSwitcherHtml()}
          <button type="button" class="icon-only-btn" data-go="catalog" aria-label="المكتبة الكاملة">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
      </div>

      ${recommended.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="book-open"></i>
          <p>إصداراتنا الحلوة جاية في الطريق قريب جداً!</p>
        </div>
      ` : `
        <div class="books-grid ${modeClass}">
          ${recommended.map(buildBookCardHtml).join("")}
        </div>
      `}
    </section>

    <!-- بطاقة «ليه لازم تثبّت تطبيق ص؟» بأيقونة ثلاثية الأبعاد تطفو وتدور 360° -->
    ${promo.enabled !== false && vis.ebooks !== false ? `
      <section class="glass-card section-card" style="background:linear-gradient(135deg, rgba(255,255,255,0.9), rgba(254,242,242,0.85));">
        <div class="hero-grid">
          <div>
            <span class="badge badge-brand" style="margin-bottom:10px;">
              <i data-lucide="smartphone" style="width:14px;height:14px;"></i>
              <span>تطبيق القراءة والبودكاست «${escapeHtml(appName)}»</span>
            </span>
            <h2 style="font-size:1.5rem;margin-bottom:8px;">${escapeHtml(promo.title || Store.labels.appPromoTitle)}</h2>
            <p class="text-muted" style="margin-bottom:14px;">${escapeHtml(promo.subtitle || Store.labels.appPromoSubtitle)}</p>

            ${(promo.features || []).length > 0 ? `
              <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:18px;">
                ${promo.features.map((ft) => `
                  <div style="display:flex;align-items:center;gap:8px;font-size:0.9rem;">
                    <i data-lucide="check-circle-2" style="width:17px;height:17px;color:var(--brand-500);flex-shrink:0;"></i>
                    <span>${escapeHtml(ft)}</span>
                  </div>
                `).join("")}
              </div>
            ` : ""}

            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${installHref ? `
                <a href="${escapeHtml(installHref)}" target="_blank" rel="noopener" class="btn btn-primary">
                  <i data-lucide="download"></i>
                  <span>ثبّت تطبيق «${escapeHtml(appName)}» الآن</span>
                </a>
              ` : ""}
              ${Store.settings.siteSubscriptionSalesEnabled !== false ? `
                <button type="button" class="btn btn-ghost" data-go="subscriptions">
                  <i data-lucide="crown"></i>
                  <span>شوف باقات الاشتراك</span>
                </button>
              ` : ""}
            </div>
          </div>

          <div style="text-align:center;">
            ${build3DAppCubeHtml(b.appIconUrl || b.faviconUrl || "", appName)}
            <small class="text-muted">لفّ الأيقونة 360° بيدك</small>
          </div>
        </div>
      </section>
    ` : ""}

    <!-- أحدث الإصدارات -->
    ${latestBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="clock"></i><span>لسّه واصل جديد</span></h2>
          <button type="button" class="icon-only-btn" data-go="catalog" aria-label="الكل">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
        <div class="books-grid ${modeClass}">
          ${latestBooks.map(buildBookCardHtml).join("")}
        </div>
      </section>
    ` : ""}

    <!-- المؤلفون بالشارة القرمزية -->
    ${vis.authors !== false && topAuthors.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="feather"></i><span>${escapeHtml(Store.labels.authorsSection)}</span></h2>
          <button type="button" class="icon-only-btn" data-go="authors" aria-label="كل المؤلفين">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
        <div class="cards-grid">
          ${topAuthors.map((a) => `
            <article class="glass-card section-card" style="display:flex;align-items:center;gap:13px;cursor:pointer;padding:14px;" data-open-author="${escapeHtml(a.id)}">
              ${a.avatarUrl
                ? `<img src="${escapeHtml(a.avatarUrl)}" style="width:54px;height:54px;border-radius:50%;object-fit:cover;flex-shrink:0;" alt="${escapeHtml(a.name)}" />`
                : `<div style="width:54px;height:54px;border-radius:50%;background:var(--brand-soft);color:var(--brand-600);font-weight:800;font-size:1.25rem;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${escapeHtml((a.name || "م").charAt(0))}</div>`
              }
              <div style="min-width:0;">
                <h3 style="font-size:0.98rem;display:flex;align-items:center;gap:5px;">
                  <span>${escapeHtml(a.name)}</span>
                  ${(a.isVerified || a.linkedEmail) ? verifiedBadgeHtml() : ""}
                </h3>
                <p class="text-muted" style="font-size:0.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(a.bio || "كاتب لدى دار صفقات كتابية")}
                </p>
              </div>
            </article>
          `).join("")}
        </div>
      </section>
    ` : ""}

    <!-- شريط نقاط التوزيع والمكتبات المعتمدة -->
    ${vis.distribution !== false ? `
      <section class="glass-card section-card" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;cursor:pointer;" data-go="distribution">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:46px;height:46px;border-radius:14px;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;">
            <i data-lucide="map-pin"></i>
          </div>
          <div>
            <h3 style="font-size:1.05rem;">فين تلاقي كتبنا على أرض الواقع؟</h3>
            <p class="text-muted" style="font-size:0.84rem;">تعرّف على أقرب مكتبة وموزّع معتمد في مدينتك مع موقعهم على الخريطة.</p>
          </div>
        </div>
        <span class="btn btn-ghost btn-sm">
          <span>شوف نقاط التوزيع</span>
          <i data-lucide="arrow-left"></i>
        </span>
      </section>
    ` : ""}
  `;

  bindBookCardEvents(container, ctx);
  bind3DBookInteractions(container);
  bind3DAppCubeInteractions(container);

  container.querySelectorAll("[data-set-vmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setBooksViewMode(btn.getAttribute("data-set-vmode"));
      render(container, ctx);
    });
  });

  container.querySelectorAll("[data-go]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.getAttribute("data-go")));
  });

  container.querySelectorAll("[data-go-cat]").forEach((el) => {
    el.addEventListener("click", () => navigate(`catalog?cat=${encodeURIComponent(el.getAttribute("data-go-cat"))}`));
  });

  container.querySelectorAll("[data-open-author]").forEach((el) => {
    el.addEventListener("click", () => navigate(`author/${el.getAttribute("data-open-author")}`));
  });

  refreshIcons(container);
}
