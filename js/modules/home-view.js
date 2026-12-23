import {
  Store,
  addToCart,
  toggleFavoriteBook,
  setBooksViewMode,
  isVipSubscriber,
  isBookAuthorVerified,
  ensureBundles,
  ensureEvents,
  ensureDistributors,
  ensureContracts,
  feature
} from "../core/store.js";
import { getRecommendedBooks } from "../core/recommendations.js";
import { serverBookHref, authorHref, SISTER_LINKS } from "../core/links.js";
import { buildContractCardHtml } from "./contracts-view.js";
import { buildBookBundleHtml, bindBookBundleEvents } from "./book-bundles.js";
import { authorAvatarSrc } from "../core/author-avatar.js";
import { isStrictlyVerifiedAuthor, isReadingFileMissing } from "../core/public-book.js";
import { buildAuthorCapsuleHtml, normalizeBookAuthors, isNoPriceBook, bookPublishState, BOOK_PUBLISH_STATES } from "../core/book-authors.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  safeCount,
  showToast,
  formatCurrency,
  updateSeoMeta,
  verifiedBadgeHtml,
  build3DBookHtml,
  bind3DBookInteractions,
  build3DAppCubeHtml,
  bind3DAppCubeInteractions,
  runButtonAction,
  triggerActionBurst
} from "../core/ui.js";

/**
 * بطاقة الكتاب الموحدة (هالة متحركة للكتب المختارة وعند التفاعل + شارة الخصم + الشارة القرمزية + زر سلة حي)
 */
export function buildBookCardHtml(book) {
  const currency = Store.settings.currency || "ج.م";
  const isFav = Store.favorites.has(book.id);
  const noPrice = isNoPriceBook(book);
  const stateMeta = BOOK_PUBLISH_STATES[bookPublishState(book)];
  const canBuyPaper = !noPrice &&
    feature("store.section.paperBooks") &&
    (book.availability === "both" || book.availability === "paper_only" || !book.availability) &&
    Number(book.paperStock ?? 1) > 0 &&
    Number(book.paperPrice) > 0;

  const hasDiscount = !noPrice && book.oldPaperPrice && Number(book.oldPaperPrice) > Number(book.paperPrice || 0);
  const discountPct = hasDiscount
    ? Math.round(((book.oldPaperPrice - book.paperPrice) / book.oldPaperPrice) * 100)
    : 0;
  const readingFileMissing = isReadingFileMissing(book);
  // «للاستعراض فقط» لا تجتمع مع البيع: كتاب يُشترى ورقيًا (وبخصم خاصة)
  // متاح للبيع، فشارة الاستعراض تظهر فقط حين لا شراء ولا سعر.
  const previewOnly = readingFileMissing && !canBuyPaper && !noPrice;

  return `
    <article class="glass-card book-card ${book.isFeatured ? "is-featured-book" : ""}" data-open-book="${escapeHtml(book.id)}">
      <div class="book-cover-wrap glass-frame">
        <a class="book-cover-link" href="${escapeHtml(serverBookHref(book.id))}" aria-label="${escapeHtml(book.title)}">
        ${book.coverUrl
          ? `<img class="book-cover-img" src="${escapeHtml(safeUrl(book.coverUrl))}" alt="${escapeHtml(book.title)}" loading="lazy" decoding="async" width="240" height="360" />`
          : `<span class="book-cover-placeholder"><i data-lucide="book-open"></i></span>`
        }
        </a>

        <div class="book-card-badges">
          ${hasDiscount ? `
            <span class="discount-ribbon-anim">
              <i data-lucide="sparkles" class="icon-sparkle" style="width:12px;height:12px;"></i>
              <span>خصم ${discountPct}%</span>
            </span>
          ` : ""}
          ${book.isFeatured ? `
            <span class="badge badge-solid">
              <i data-lucide="award" style="width:12px;height:12px;"></i>
              <span>مختار</span>
            </span>
          ` : ""}
          ${noPrice ? `
            <span class="badge ${stateMeta.cls}"><i data-lucide="${stateMeta.icon}" style="width:12px;height:12px;"></i><span>${stateMeta.label}</span></span>
          ` : previewOnly ? `
            <span class="badge badge-warning"><span>للاستعراض فقط</span></span>
          ` : book.isFree ? `
            <span class="badge badge-success">
              <i data-lucide="gift" style="width:12px;height:12px;"></i>
              <span>مجاني</span>
            </span>
          ` : ""}
        </div>

        <button
          type="button"
          class="icon-only-btn book-card-fav ${isFav ? "active" : ""}"
          data-fav-book="${escapeHtml(book.id)}"
          aria-label="${isFav ? "إزالة من المفضلة" : "إضافة للمفضلة"}"
          title="${isFav ? "في المفضلة" : "أضف للمفضلة"}"
        >
          <i data-lucide="heart"></i>
        </button>
      </div>

      <div class="book-card-body">
        <h3 class="book-card-title"><a href="${escapeHtml(serverBookHref(book.id))}">${escapeHtml(book.title)}</a></h3>
        <div class="book-card-author">${buildAuthorCapsuleHtml(book, { records: Store.authors, size: "sm", href: normalizeBookAuthors(book)[0]?.id ? authorHref(normalizeBookAuthors(book)[0].id) : "" })}</div>

        ${Number(book.ratingCount || 0) > 0 ? `
          <div class="stars-row" style="font-size:0.76rem;color:var(--text-secondary);">
            <i data-lucide="star" style="fill:var(--star-gold);"></i>
            <strong class="tabular-nums">${Number(book.ratingAvg || 0).toFixed(1)}</strong>
            <span class="tabular-nums">(${safeCount(book.ratingCount)})</span>
          </div>
        ` : ""}

        <div class="book-card-footer">
          <div>
            ${canBuyPaper ? `
              <span class="price-tag">${formatCurrency(book.paperPrice || 0, currency)}</span>
              ${hasDiscount ? `<span class="price-old">${formatCurrency(book.oldPaperPrice, currency)}</span>` : ""}
            ` : `
              <span class="badge ${noPrice ? stateMeta.cls : "badge-brand"}">
                <i data-lucide="${noPrice ? stateMeta.icon : "smartphone"}" style="width:12px;height:12px;"></i>
                <span>${noPrice ? `${stateMeta.label} — بلا سعر` : previewOnly ? "للاستعراض والمناقشة" : `تطبيق ${escapeHtml(Store.labels.appName || "SAAD")}`}</span>
              </span>
            `}
          </div>

          ${canBuyPaper ? `
            <button
              type="button"
              class="cart-add-pill"
              data-quick-cart="${escapeHtml(book.id)}"
              aria-label="أضف للسلة"
              title="أضف للسلة"
            >
              <i data-lucide="shopping-bag"></i>
            </button>
          ` : `
            <button
              type="button"
              class="icon-only-btn"
              data-open-book="${escapeHtml(book.id)}"
              aria-label="افتح الكتاب"
              title="افتح التفاصيل"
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
 * ربط تفاعلات بطاقات الكتب مع قفل النقر المزدوج، التحوّل الحي، والفرقعة التأكيدية
 */
export function bindBookCardEvents(root, { navigate, promptLogin }) {
  root.querySelectorAll("[data-open-book]").forEach((el) => {
    if (el.dataset.boundOpen === "1") return;
    el.dataset.boundOpen = "1";
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-fav-book]") || e.target.closest("[data-quick-cart]") || e.target.closest(".author-capsule")) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      navigate(`book/${el.getAttribute("data-open-book")}`);
    });
  });

  root.querySelectorAll("[data-fav-book]").forEach((btn) => {
    if (btn.dataset.boundFav === "1") return;
    btn.dataset.boundFav = "1";
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (btn.dataset.busy === "1") return;

      const bookId = btn.getAttribute("data-fav-book");
      btn.dataset.busy = "1";
      btn.disabled = true;
      btn.setAttribute("aria-busy", "true");
      btn.classList.add("is-loading");
      btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span>`;

      try {
        const res = await toggleFavoriteBook(bookId);
        if (res?.requiresLogin) {
          btn.classList.remove("is-loading");
          btn.innerHTML = `<i data-lucide="heart"></i>`;
          refreshIcons(btn);
          return promptLogin("سجّل دخولك عشان تحفظ الكتب في مفضلتك وترجع لها في أي وقت.");
        }

        const isAdded = Boolean(res?.added);
        btn.classList.remove("is-loading");
        btn.classList.toggle("active", isAdded);
        btn.setAttribute("aria-label", isAdded ? "إزالة من المفضلة" : "إضافة للمفضلة");
        btn.innerHTML = `<i data-lucide="heart"></i>`;
        refreshIcons(btn);

        if (isAdded) {
          btn.classList.remove("heart-pop");
          void btn.offsetWidth;
          btn.classList.add("heart-pop");
          triggerActionBurst(btn, "#C4324B");
          showToast("اتحفظ في المفضلة.", "success", 2400);
        } else {
          showToast("اتشال من المفضلة.", "info", 2200);
        }
      } catch (err) {
        btn.classList.remove("is-loading");
        btn.innerHTML = `<i data-lucide="heart"></i>`;
        refreshIcons(btn);
        showToast(err?.message || "تعذر تحديث المفضلة حالياً.", "danger");
      } finally {
        btn.disabled = false;
        btn.removeAttribute("aria-busy");
        delete btn.dataset.busy;
      }
    });
  });

  root.querySelectorAll("[data-quick-cart]").forEach((btn) => {
    if (btn.dataset.boundCart === "1") return;
    btn.dataset.boundCart = "1";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const book = Store.books.find((b) => b.id === btn.getAttribute("data-quick-cart"));
      if (!book) return;

      runButtonAction(
        btn,
        async () => {
          const res = await addToCart({
            id: book.id,
            type: "book",
            title: book.title,
            unitPrice: book.paperPrice || 0,
            image: book.coverUrl || "",
            qty: 1,
            paperStock: book.paperStock
          });
          if (res?.busy) return false;
          if (res?.error) {
            showToast("هذا الكتاب غير متاح للشراء الورقي حالياً.", "warning", 2600);
            return false;
          }
          showToast(
            res?.capped ? `وصلت لأقصى كمية متاحة من «${book.title}».` : `تمت إضافة «${book.title}» إلى السلة.`,
            res?.capped ? "warning" : "success",
            2600
          );
          return true;
        },
        {
          iconOnly: true,
          doneIcon: "check",
          doneDuration: 950,
          burst: true,
          burstColor: "#16A34A"
        }
      );
    });
  });
}

export function buildViewModeSwitcherHtml() {
  const m = Store.viewMode;
  return `
    <div style="display:flex;align-items:center;gap:6px;" role="group" aria-label="طريقة عرض الكتب">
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

/**
 * بطاقة عرض باقات الاشتراك الاحترافية (بأسلوب الشركات) لإبرازها بأناقة داخل الصفحات بدون زحمة في الترويسة
 */
export function buildSubscriptionShowcaseHtml({
  eyebrow = null,
  headline = null,
  subtext = null,
  ctaLabel = null
} = {}) {
  if (
    isVipSubscriber() ||
    !feature("store.subscriptions") ||
    !feature("store.section.ebooks") ||
    Store.packages.length === 0
  ) {
    return "";
  }

  const appName = Store.labels.appName || "SAAD";
  const currency = Store.settings.currency || "ج.م";
  const featuredPkg = Store.packages.find((p) => p.isPopular) || Store.packages[0];
  const hasDisc = featuredPkg.oldPrice && Number(featuredPkg.oldPrice) > Number(featuredPkg.price || 0);
  const discPct = hasDisc
    ? Math.round(((featuredPkg.oldPrice - featuredPkg.price) / featuredPkg.oldPrice) * 100)
    : 0;
  const highlights = (featuredPkg.features || []).slice(0, 3);

  return `
    <section class="sub-showcase-banner" aria-label="عضوية القراءة الرقمية">
      <div style="position:relative;z-index:1;display:flex;flex-direction:column;gap:10px;">
        <span class="sub-showcase-pill">
          <i data-lucide="crown" class="icon-pulse" style="width:14px;height:14px;"></i>
          <span>${escapeHtml(eyebrow || `عضوية تطبيق «${appName}» الرقمية`)}</span>
        </span>

        <h2 style="font-size:clamp(1.22rem,2.4vw,1.65rem);line-height:1.35;">
          ${escapeHtml(headline || `مكتبة كاملة مفتوحة لك في تطبيق «${appName}» بلا حدود`)}
        </h2>

        <p style="font-size:0.9rem;color:rgba(255,255,255,0.86);line-height:1.7;max-width:520px;">
          ${escapeHtml(subtext || featuredPkg.promoTagline || `اشترك مرة واحدة وتصفّح كافة الروايات والكتب الرقمية المحمية على حتى ${featuredPkg.maxDevices || 5} أجهزة بمزامنة فورية.`)}
        </p>

        ${highlights.length > 0 ? `
          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:2px;">
            ${highlights.map((ft) => `
              <span style="display:inline-flex;align-items:center;gap:6px;font-size:0.82rem;color:rgba(255,255,255,0.92);">
                <i data-lucide="check-circle-2" style="width:15px;height:15px;color:#FDE68A;flex-shrink:0;"></i>
                <span>${escapeHtml(ft)}</span>
              </span>
            `).join("")}
          </div>
        ` : ""}
      </div>

      <div class="sub-showcase-card" data-physics data-physics-depth="10" data-physics-drift="5" data-physics-tilt="4">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:0.96rem;color:#fff;display:inline-flex;align-items:center;gap:6px;">
            <i data-lucide="sparkles" class="icon-sparkle" style="width:15px;height:15px;color:#FDE68A;"></i>
            <span>${escapeHtml(featuredPkg.name)}</span>
          </strong>
          ${hasDisc ? `<span class="discount-ribbon-anim">وفر ${discPct}%</span>` : `<span class="badge" style="background:rgba(255,255,255,0.16);color:#fff;">${featuredPkg.durationDays || 30} يوم</span>`}
        </div>

        <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;">
          <span class="sub-showcase-price">${formatCurrency(featuredPkg.price || 0, currency)}</span>
          ${hasDisc ? `<span style="font-size:0.86rem;color:rgba(255,255,255,0.62);text-decoration:line-through;">${formatCurrency(featuredPkg.oldPrice, currency)}</span>` : ""}
          <span style="font-size:0.8rem;color:rgba(255,255,255,0.82);">/ ${featuredPkg.durationDays || 30} يوم</span>
        </div>

        <div style="font-size:0.8rem;color:rgba(255,255,255,0.84);display:flex;align-items:center;gap:6px;">
          <i data-lucide="smartphone" style="width:14px;height:14px;color:#FDE68A;"></i>
          <span>يعمل على ${featuredPkg.maxDevices || 5} أجهزة • تفعيل فوري على حسابك</span>
        </div>

        <button type="button" class="btn sub-showcase-btn btn-block" data-go="subscriptions" style="margin-top:4px;">
          <i data-lucide="crown"></i>
          <span>${escapeHtml(ctaLabel || (Store.packages.length > 1 ? `استكشف جميع الباقات (${Store.packages.length})` : "اشترك الآن"))}</span>
          <i data-lucide="arrow-left"></i>
        </button>
      </div>
    </section>
  `;
}

export async function render(container, ctx) {
  const { navigate } = ctx;
  const b = Store.branding;
  const hero = b.hero || {};
  const promo = b.appPromo || {};
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const appName = Store.labels.appName || "SAAD";

  updateSeoMeta({
    title: siteName,
    description: hero.subtitle || `${siteName} — متجر الإصدارات الورقية وبوابة القراءة الرقمية.`,
    image: b.ogImageUrl || b.logoUrl || "./assets/icon.svg",
    ogType: "website",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BookStore",
      name: siteName,
      url: window.location.origin,
      inLanguage: "ar"
    }
  });

  // تحميل التعاقدات عند تفعيل شريطها فقط؛ تأجيل جلب العروض/الفعاليات/التوزيع حتى يفتح المستخدم صفحتها
  const homeContracts = feature("contracts.tab") && feature("contracts.home_strip")
    ? (await ensureContracts().catch(() => [])).slice(0, 3)
    : [];

  const recommended = getRecommendedBooks(8);
  const spotlightBook = recommended.find((bk) => bk.isFeatured) || recommended[0] || null;
  const latestBooks = Store.books.slice(0, 8);
  const topAuthors = Store.authors.slice(0, 6);
  const vip = isVipSubscriber();
  const modeClass = Store.viewMode === "shelf" ? "shelf-mode" : Store.viewMode === "list" ? "list-mode" : "";
  const links = Store.settings.appLinks || {};
  const installHref = (links.googlePlayEnabled && links.googlePlayUrl) || links.directApkUrl || "";

  container.innerHTML = `
    <!-- الواجهة العلوية النظيفة: النص التعريفي + الكتاب البارز 360° بهالته المتحركة -->
    ${(hero.showText !== false || spotlightBook) ? `
      <section class="glass-card hero-card">
        <div class="hero-grid ${hero.showText === false ? "centered-only" : ""}">
          ${hero.showText !== false ? `
            <div>
              <div class="badge badge-brand" style="margin-bottom:10px;">
                <i data-lucide="sparkles" class="icon-sparkle"></i>
                <span>${escapeHtml(hero.badge || siteName)}</span>
              </div>
              <h1 class="hero-title-one-line" style="line-height:1.32;margin-bottom:10px;">
                ${escapeHtml(hero.title || `كتابك الورقي لحد باب بيتك، والرقمي في تطبيق ${appName}`)}
              </h1>
              <p id="hero-subtitle" class="text-muted hidden" style="font-size:0.95rem;margin-bottom:18px;max-width:540px;">
                ${escapeHtml(hero.subtitle || "")}
              </p>
              <div id="hero-quote-root"></div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="btn btn-library" data-go="catalog">
                  <i data-lucide="book-open"></i>
                  <span>لفّ في المكتبة</span>
                </button>
                ${feature("store.subscriptions") && Store.packages.length > 0 ? `
                  <button type="button" class="btn btn-ghost" data-go="subscriptions">
                    <i data-lucide="crown" class="icon-pulse" style="color:var(--vip-gold);"></i>
                    <span>${vip ? "إدارة باقتك" : `باقات تطبيق ${escapeHtml(appName)}`}</span>
                  </button>
                ` : ""}
              </div>
            </div>
          ` : ""}

          ${spotlightBook ? `
            <div>
              ${build3DBookHtml(spotlightBook, { compact: hero.showText !== false, showHint: true })}
              <div style="text-align:center;margin-top:10px;">
                <button type="button" class="btn btn-ghost btn-sm" data-open-book="${escapeHtml(spotlightBook.id)}">
                  <i data-lucide="book-open-text"></i>
                  <span>${escapeHtml(spotlightBook.title)}</span>
                  <i data-lucide="arrow-left"></i>
                </button>
              </div>
            </div>
          ` : ""}
        </div>
      </section>
    ` : ""}

    <!-- شريط الأقسام المتحرك يمين/يسار -->
    ${Store.categories.length > 0 ? `
      <div class="pills-strip" aria-label="الأقسام">
        <button type="button" class="pill-btn active" data-go="catalog">
          <i data-lucide="layers"></i>
          <span>كل الكتب</span>
        </button>
        ${Store.categories.map((c) => `
          <button type="button" class="pill-btn" data-go-cat="${escapeHtml(c.id)}">
            <i data-lucide="bookmark"></i>
            <span>${escapeHtml(c.name)}</span>
          </button>
        `).join("")}
      </div>
    ` : ""}

    ${buildBookBundleHtml({ pageKey: "home", slot: 0 })}

    <!-- مختارات على ذوقك مع محوّل الرفوف / الشبكي / الأفقي -->
    <section>
      <div class="section-header">
        <h2 class="section-title">
          <i data-lucide="flame" class="icon-pulse"></i>
          <span>مختارات على ذوقك</span>
        </h2>
        <div style="display:flex;align-items:center;gap:8px;">
          ${buildViewModeSwitcherHtml()}
          <button type="button" class="icon-only-btn" data-go="catalog" aria-label="المكتبة الكاملة" title="عرض الكل">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
      </div>

      ${recommended.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="book-open"></i>
          <p>إصداراتنا الحلوة جاية في الطريق قريب جداً.</p>
        </div>
      ` : `
        <div class="books-grid ${modeClass}">
          ${recommended.map(buildBookCardHtml).join("")}
        </div>
      `}
    </section>

    ${buildBookBundleHtml({ pageKey: "home", slot: 1 })}

    ${homeContracts.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="file-signature" class="icon-float"></i><span>أحدث تعاقدات الدار</span></h2>
          <a class="btn btn-ghost btn-sm" href="?p=contracts"><span>كل التعاقدات</span><i data-lucide="arrow-left"></i></a>
        </div>
        <div class="cards-grid contracts-grid">${homeContracts.map(buildContractCardHtml).join("")}</div>
      </section>
    ` : ""}

    <!-- عرض باقات الاشتراك الاحترافي داخل الصفحة (لغير المشتركين، بأسلوب الشركات وبدون إزدحام الترويسة) -->
    ${buildSubscriptionShowcaseHtml()}

    <!-- أحدث الإصدارات -->
    ${latestBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="clock" class="icon-float"></i>
            <span>لسّه واصل جديد</span>
          </h2>
          <button type="button" class="icon-only-btn" data-go="catalog" aria-label="الكل" title="عرض الكل">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
        <div class="books-grid ${modeClass}">
          ${latestBooks.map(buildBookCardHtml).join("")}
        </div>
      </section>
    ` : ""}

    <!-- بطاقة «ليه لازم تثبّت تطبيق SAAD؟» بأيقونة ثلاثية الأبعاد تطفو وتدور 360° -->
    ${promo.enabled !== false && feature("store.section.ebooks") ? `
      <section class="glass-card section-card app-promo-card">
        <div class="hero-grid">
          <div>
            <span class="badge badge-brand" style="margin-bottom:10px;">
              <i data-lucide="smartphone" class="icon-float"></i>
              <span>تطبيق القراءة والبودكاست «${escapeHtml(appName)}»</span>
            </span>
            <h2 style="font-size:1.5rem;margin-bottom:8px;">${escapeHtml(promo.title || Store.labels.appPromoTitle)}</h2>
            <p class="text-muted" style="margin-bottom:14px;">${escapeHtml(promo.subtitle || Store.labels.appPromoSubtitle)}</p>

            ${(() => { const st = Store.catalogStats || {}; const nb = st.books || Store.books.length; const na = st.authors || Store.authors.length; return (nb > 0 || na > 0) ? `<div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:14px;">${nb > 0 ? `<span style="display:inline-flex;align-items:center;gap:6px;font-size:0.9rem;"><i data-lucide="book-open" style="width:16px;height:16px;color:var(--brand-500);"></i><strong class="tabular-nums">${nb}</strong><span>كتاب في مكتبة التطبيق</span></span>` : ""}${na > 0 ? `<span style="display:inline-flex;align-items:center;gap:6px;font-size:0.9rem;"><i data-lucide="feather" style="width:16px;height:16px;color:var(--brand-500);"></i><strong class="tabular-nums">${na}</strong><span>مؤلفاً لدى الدار</span></span>` : ""}</div>` : ""; })()}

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
                <a href="${escapeHtml(safeUrl(installHref))}" target="_blank" rel="noopener" class="btn btn-primary">
                  <i data-lucide="download"></i>
                  <span>ثبّت تطبيق «${escapeHtml(appName)}» الآن</span>
                </a>
              ` : ""}
              <a href="${SISTER_LINKS.app}" class="btn btn-ghost">
                <i data-lucide="smartphone"></i>
                <span>صفحة تطبيق «${escapeHtml(appName)}»</span>
              </a>
              ${feature("store.subscriptions") ? `
                <button type="button" class="btn btn-ghost" data-go="subscriptions">
                  <i data-lucide="crown"></i>
                  <span>${vip ? "تفاصيل باقتك" : "شوف باقات الاشتراك"}</span>
                </button>
              ` : ""}
            </div>
          </div>

          <div style="text-align:center;">
            ${build3DAppCubeHtml(b.appIconUrl || b.faviconUrl || "", appName)}
            <small class="text-muted" style="display:inline-flex;align-items:center;gap:5px;">
              <i data-lucide="move-3d" style="width:14px;height:14px;color:var(--brand-500);"></i>
              <span>لفّ الأيقونة 360° بيدك</span>
            </small>
          </div>
        </div>
      </section>
    ` : ""}

    ${buildBookBundleHtml({ pageKey: "home", slot: 2 })}

    <!-- المؤلفون بالشارة القرمزية -->
    ${feature("store.section.authors") && topAuthors.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="feather" class="icon-wiggle"></i>
            <span>${escapeHtml(Store.labels.authorsSection)}</span>
          </h2>
          <button type="button" class="icon-only-btn" data-go="authors" aria-label="كل المؤلفين" title="كل المؤلفين">
            <i data-lucide="arrow-left"></i>
          </button>
        </div>
        <div class="cards-grid">
          ${topAuthors.map((a) => `
            <article class="glass-card section-card" style="display:flex;align-items:center;gap:13px;cursor:pointer;padding:14px;" data-open-author="${escapeHtml(a.id)}">
              <img src="${escapeHtml(authorAvatarSrc(a))}" style="width:54px;height:54px;border-radius:50%;object-fit:cover;flex-shrink:0;border:2px solid var(--sfq-surface, #fff);box-shadow:var(--shadow-xs);" alt="${escapeHtml(a.name)}" loading="lazy" decoding="async" width="54" height="54" />
              <div style="min-width:0;flex:1;">
                <h3 style="font-size:0.98rem;display:flex;align-items:center;gap:5px;">
                  <a href="${escapeHtml(authorHref(a.id))}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.name)}</a>
                  ${isStrictlyVerifiedAuthor(a) ? verifiedBadgeHtml() : ""}
                </h3>
                <p class="text-muted" style="font-size:0.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">
                  ${escapeHtml(a.bio || "كاتب لدى دار صفقات كتابية")}
                </p>
              </div>
              <i data-lucide="arrow-left" style="width:16px;height:16px;color:var(--text-muted);flex-shrink:0;"></i>
            </article>
          `).join("")}
        </div>
      </section>
    ` : ""}

    <!-- بطاقة نقاط التوزيع والمكتبات المعتمدة -->
    ${feature("store.section.distribution") ? `
      <section class="glass-card section-card" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;cursor:pointer;" data-go="distribution">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:46px;height:46px;border-radius:14px;background:var(--brand-soft);color:var(--brand-text,#A3243A);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <i data-lucide="map-pin" class="icon-float"></i>
          </div>
          <div>
            <h3 style="font-size:1.05rem;">فين تلاقي كتبنا على أرض الواقع؟</h3>
            <p class="text-muted" style="font-size:0.84rem;">تعرّف على أقرب مكتبة وموزّع معتمد في مدينتك مع موقعهم على الخريطة.</p>
          </div>
        </div>
        <span class="btn btn-ghost btn-sm">
          <i data-lucide="store"></i>
          <span>شوف نقاط التوزيع</span>
          <i data-lucide="arrow-left"></i>
        </span>
      </section>
    ` : ""}
  `;

  bindBookCardEvents(container, ctx);
  bindBookBundleEvents(container);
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
    el.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      navigate(`author/${el.getAttribute("data-open-author")}`);
    });
  });

  refreshIcons(container);
}
