import {
  db,
  collection,
  doc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  increment,
  arrayUnion,
  arrayRemove,
  serverTimestamp
} from "../core/firebase-client.js";
import {
  Store,
  ensureBookById,
  addToCart,
  toggleFavoriteBook,
  registerStockAlert,
  recordInterestSignal,
  isVipSubscriber,
  isAuthorVerified,
  isBookAuthorVerified,
  ensureContracts,
  feature
} from "../core/store.js";
import { getSimilarBooks } from "../core/recommendations.js";
import { isReadingFileMissing, READING_FILE_MISSING_LABEL } from "../core/public-book.js";
import {
  buildBookCardHtml,
  bindBookCardEvents,
  buildSubscriptionShowcaseHtml
} from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  safeCount,
  showToast,
  openModal,
  closeModal,
  confirmAction,
  formatCurrency,
  formatDateArabic,
  updateSeoMeta,
  verifiedBadgeHtml,
  build3DBookHtml,
  bind3DBookInteractions,
  runButtonAction,
  triggerActionBurst
} from "../core/ui.js";
import { stripEmoji } from "../core/safe.js";
import { isStrictlyVerifiedAuthor } from "../core/public-book.js";
import { contractHref, serverBookHref, saadBookPath, saadOpenInAppUrl, authorHref } from "../core/links.js";
import { buildAuthorCapsuleHtml, normalizeBookAuthors, allAuthorNames, primaryAuthorLabel, isNoPriceBook, bookPublishState, BOOK_PUBLISH_STATES, isVerifiedBookAuthor } from "../core/book-authors.js";
import { authorAvatarSrc } from "../core/author-avatar.js";

function triggerSmartDeepLink(book) {
  const links = Store.settings.appLinks || {};
  // رابط عميق موحّد من links.js (saad://، وعلى أندرويد intent بالحزمة
  // مع احتياط لصفحة التطبيق إن لم يكن مثبتاً).
  const deepUrl = saadOpenInAppUrl(saadBookPath(book.id), links, navigator.userAgent || "");
  const appName = Store.labels.appName || "SAAD";

  const showInstallModal = () => {
    const btns = [];
    if (links.googlePlayEnabled && links.googlePlayUrl) {
      btns.push(`
        <a href="${escapeHtml(safeUrl(links.googlePlayUrl))}" target="_blank" rel="noopener" class="btn btn-primary btn-block">
          <i data-lucide="smartphone"></i>
          <span>تثبيت من Google Play</span>
        </a>
      `);
    }
    if (links.appGalleryEnabled && links.appGalleryUrl) {
      btns.push(`
        <a href="${escapeHtml(safeUrl(links.appGalleryUrl))}" target="_blank" rel="noopener" class="btn btn-dark btn-block">
          <i data-lucide="store"></i>
          <span>تثبيت من المتجر البديل</span>
        </a>
      `);
    }
    if (links.directApkEnabled && links.directApkUrl) {
      btns.push(`
        <a href="${escapeHtml(safeUrl(links.directApkUrl))}" target="_blank" rel="noopener" class="btn btn-ghost btn-block">
          <i data-lucide="download"></i>
          <span>تحميل مباشر (APK)</span>
        </a>
      `);
    }

    openModal({
      title: `اقرأ «${book.title}» في تطبيق ${appName}`,
      icon: "smartphone",
      bodyHtml: `
        <div style="display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);">
          <i data-lucide="shield-check" style="width:20px;height:20px;color:var(--brand-500);flex-shrink:0;margin-top:2px;"></i>
          <p class="text-muted" style="font-size:0.9rem;line-height:1.7;">
            النسخة الرقمية محمية وتُفتح داخل تطبيق «${escapeHtml(appName)}» فقط (بمعاينة مجانية ${book.isFree ? "كاملة" : `${safeCount(book.previewPercent ?? 10)}%`} للزوار). لو التطبيق عندك افتحه مباشرة، أو ثبّته من هنا:
          </p>
        </div>
        <a href="${escapeHtml(deepUrl)}" class="btn btn-primary btn-lg btn-block">
          <i data-lucide="external-link"></i>
          <span>فتح الكتاب داخل تطبيق «${escapeHtml(appName)}»</span>
        </a>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">
          ${btns.length > 0 ? btns.join("") : `
            <div class="badge badge-neutral" style="justify-content:center;padding:10px;">
              <i data-lucide="clock"></i>
              <span>روابط التحميل هتتوفر فور إطلاق التطبيق.</span>
            </div>
          `}
        </div>
      `
    });
  };

  const t0 = Date.now();
  let blurred = false;
  const onBlur = () => { blurred = true; };
  window.addEventListener("blur", onBlur, { once: true });
  window.location.href = deepUrl;

  setTimeout(() => {
    window.removeEventListener("blur", onBlur);
    if (!blurred && Date.now() - t0 < 2200) showInstallModal();
  }, 1050);
}

export async function render(container, ctx) {
  const { id, navigate, promptLogin, setContextualDock, autoOpenApp } = ctx;

  container.innerHTML = `
    <div class="boot-skeleton" aria-hidden="true">
      <div class="skeleton-block" style="height:340px;"></div>
      <div class="skeleton-block" style="height:170px;"></div>
    </div>
  `;

  const book = await ensureBookById(id);
  if (ctx.isStale?.()) return;

  if (!book) {
    container.innerHTML = `
      <div class="glass-card empty-state">
        <i data-lucide="book-x"></i>
        <p>ملقيناش الكتاب ده، يمكن اتنقل أو اتمسح.</p>
        <button type="button" class="btn btn-primary" style="margin-top:12px;" data-back-cat>
          <i data-lucide="arrow-right"></i>
          <span>رجوع للمكتبة</span>
        </button>
      </div>
    `;
    container.querySelector("[data-back-cat]")?.addEventListener("click", () => navigate("catalog"));
    refreshIcons(container);
    return;
  }

  recordInterestSignal(book);
  if (Store.user && !ctx._skipViewCount) {
    updateDoc(doc(db, "books", book.id), { viewsCount: increment(1) }).catch(() => {});
  }

  const currency = Store.settings.currency || "ج.م";
  const appName = Store.labels.appName || "SAAD";
  const noPrice = isNoPriceBook(book);
  const stateMeta = BOOK_PUBLISH_STATES[bookPublishState(book)];
  const bookAuthorsList = normalizeBookAuthors(book, Store.authors);
  const canBuyPaper = !noPrice &&
    feature("store.section.paperBooks") &&
    (book.availability === "both" || book.availability === "paper_only" || !book.availability) &&
    Number(book.paperStock ?? 1) > 0 &&
    Number(book.paperPrice) > 0;
  const readingFileMissing = isReadingFileMissing(book);
  const canReadDigital = !noPrice &&
    feature("store.section.ebooks") && !readingFileMissing && book.availability !== "paper_only";
  const isOutOfPaper = !noPrice && (
    book.availability === "paper_out_of_stock" ||
    (book.availability !== "ebook_only" && Number(book.paperStock ?? 1) <= 0));
  const hasDiscount = !noPrice &&
    book.oldPaperPrice && Number(book.oldPaperPrice) > Number(book.paperPrice || 0);
  const discountPct = hasDiscount
    ? Math.round(((book.oldPaperPrice - book.paperPrice) / book.oldPaperPrice) * 100)
    : 0;

  // حقن وسوم SEO وبنية المنتج الرسمية لمحركات البحث ويوتيوب
  const shareBase = (
    Store.settings.appLinks?.webBaseUrl ||
    window.location.origin + window.location.pathname
  ).replace(/\/+$/, "");
  const canonicalUrl = `${shareBase}/?p=book&id=${encodeURIComponent(book.id)}`;

  updateSeoMeta({
    title: `${book.title} — ${primaryAuthorLabel(book) || ""} | ${Store.labels.siteName}`,
    description: (stripEmoji(book.description) || `اطلب كتاب ${book.title} من ${Store.labels.siteName}`).slice(0, 155),
    image: book.coverUrl || Store.branding.ogImageUrl || "./assets/icon.svg",
    ogType: "product",
    price: canBuyPaper ? (book.paperPrice || 0) : "",
    currencyCode: Store.settings.currencyCode || "EGP",
    availability: canBuyPaper ? "in stock" : "out of stock",
    canonicalUrl,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": ["Book", "Product"],
      name: book.title,
      author: allAuthorNames(book).map((name) => ({ "@type": "Person", name })),
      isbn: book.isbn || undefined,
      numberOfPages: safeCount(book.pagesCount) || undefined,
      image: book.coverUrl ? [book.coverUrl] : undefined,
      description: stripEmoji(book.description) || undefined,
      brand: { "@type": "Brand", name: Store.labels.siteName },
      aggregateRating:
        Number(book.ratingCount || 0) > 0
          ? {
              "@type": "AggregateRating",
              ratingValue: Number(book.ratingAvg || 5),
              reviewCount: Number(book.ratingCount || 1)
            }
          : undefined,
      offers: canBuyPaper
        ? {
            "@type": "Offer",
            url: canonicalUrl,
            priceCurrency: Store.settings.currencyCode || "EGP",
            price: Number(book.paperPrice || 0),
            availability: "https://schema.org/InStock"
          }
        : undefined
    }
  });

  // جلب التقييمات والتعليقات عند فتح الكتاب فقط (محددة بسقف لحماية حصة القراءة)
  const [revSnap, comSnap] = await Promise.all([
    getDocs(query(collection(db, "reviews"), where("bookId", "==", book.id), limit(50))).catch(() => ({ docs: [] })),
    getDocs(query(collection(db, "comments"), where("bookId", "==", book.id), limit(50))).catch(() => ({ docs: [] }))
  ]);
  if (ctx.isStale?.()) return;

  const reviews = revSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

  const comments = comSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

  const myExistingReview = Store.user
    ? reviews.find((r) => r.userId === Store.user.uid) || null
    : null;

  const isFav = Store.favorites.has(book.id);

  const rerenderSameBook = () =>
    render(container, { ...ctx, autoOpenApp: false, _skipViewCount: true });

  // دالة موحدة لإضافة الكتاب للسلة بحماية ضد النقر المزدوج وتفاعل حي
  const executeAddBookToCart = (triggerBtn, opts = {}) =>
    runButtonAction(
      triggerBtn,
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
        loadingText: opts.compact ? "" : "جاري الإضافة...",
        doneText: opts.compact ? "تم" : "تمت الإضافة للسلة",
        doneIcon: "check",
        doneDuration: 1050,
        burst: true,
        burstColor: "#16A34A",
        iconOnly: Boolean(opts.iconOnly)
      }
    );

  // الشريط السفلي العائم المتكيّف لصفحة الكتاب
  const dockActions = [
    { id: "back", icon: "arrow-right", label: "رجوع", onClick: () => navigate("catalog") }
  ];

  if (canBuyPaper) {
    dockActions.push({
      id: "buy",
      icon: "shopping-bag",
      label: "للسلة",
      showText: true,
      variant: "primary",
      onClick: (btn) => executeAddBookToCart(btn, { compact: true })
    });
  } else if (isOutOfPaper) {
    dockActions.push({
      id: "alert",
      icon: "bell-ring",
      label: "أعلمني",
      showText: true,
      variant: "primary",
      onClick: () => document.getElementById("btn-stock-alert")?.click()
    });
  }

  if (canReadDigital) {
    dockActions.push({
      id: "app",
      icon: "smartphone",
      label: `تطبيق ${appName}`,
      variant: "dark",
      onClick: () => triggerSmartDeepLink(book)
    });
  }

  dockActions.push(
    {
      id: "fav",
      icon: "heart",
      label: isFav ? "في المفضلة" : "المفضلة",
      variant: isFav ? "liked" : "",
      onClick: async (btn) => {
        if (!btn || btn.dataset.busy === "1") return;
        btn.dataset.busy = "1";
        btn.disabled = true;
        btn.setAttribute("aria-busy", "true");
        btn.classList.add("is-loading");
        try {
          const res = await toggleFavoriteBook(book.id);
          if (res?.requiresLogin) {
            return promptLogin("سجّل دخولك عشان تحفظ الكتاب في المفضلة.");
          }
          const added = Boolean(res?.added);
          btn.classList.toggle("ctx-liked", added);
          if (added) {
            triggerActionBurst(btn, "#C4324B");
            showToast("تم حفظ الكتاب في المفضلة.", "success", 2400);
          } else {
            showToast("تمت إزالة الكتاب من المفضلة.", "info", 2200);
          }
        } catch (err) {
          showToast(err?.message || "تعذر تحديث المفضلة حالياً.", "danger");
        } finally {
          btn.classList.remove("is-loading");
          btn.disabled = false;
          btn.removeAttribute("aria-busy");
          delete btn.dataset.busy;
        }
      }
    },
    {
      id: "share",
      icon: "share-2",
      label: "مشاركة",
      onClick: (btn) => shareBookLink(book, serverBookHref(book.id), btn)
    }
  );
  setContextualDock?.(dockActions);

  // حساب توزيع النجوم
  const totalReviews = reviews.length;
  const avgRating =
    totalReviews > 0
      ? reviews.reduce((s, r) => s + Number(r.rating || 5), 0) / totalReviews
      : Number(book.ratingAvg || 0);

  const starBuckets = [5, 4, 3, 2, 1].map((star) => {
    const cnt = reviews.filter((r) => Math.round(Number(r.rating || 5)) === star).length;
    return { star, pct: totalReviews > 0 ? Math.round((cnt / totalReviews) * 100) : 0 };
  });

  // تنظيم التعليقات المتشعبة
  const topComments = comments.filter((c) => !c.parentId);
  const repliesMap = new Map();
  comments
    .filter((c) => c.parentId)
    .forEach((rep) => {
      if (!repliesMap.has(rep.parentId)) repliesMap.set(rep.parentId, []);
      repliesMap.get(rep.parentId).push(rep);
    });

  const similarBooks = getSimilarBooks(book, 6);
  const bookContracts = feature("contracts.tab")
    ? (await ensureContracts().catch(() => [])).filter((c) => c.bookId === book.id).slice(0, 3)
    : [];
  if (ctx.isStale?.()) return;

  container.innerHTML = `
    <!-- البطاقة الفاخرة للكتاب: مجسم 360° بهالته الضوئية + كافة التفاصيل -->
    <section class="glass-card section-card">
      <div class="book-detail-hero">
        <div>
          ${build3DBookHtml(book, { compact: false, showHint: true })}
        </div>

        <div style="display:flex;flex-direction:column;gap:11px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${noPrice ? `
              <span class="badge ${stateMeta.cls}">
                <i data-lucide="${stateMeta.icon}"></i>
                <span>${stateMeta.label} — بلا سعر وبلا شراء</span>
              </span>
            ` : ""}
            ${book.category ? `
              <span class="badge badge-brand">
                <i data-lucide="bookmark"></i>
                <span>${escapeHtml(book.category)}</span>
              </span>
            ` : ""}
            ${book.branchName ? `
              <span class="badge badge-neutral">
                <i data-lucide="tag"></i>
                <span>${escapeHtml(book.branchName)}</span>
              </span>
            ` : ""}
            ${hasDiscount ? `
              <span class="discount-ribbon-anim">
                <i data-lucide="sparkles" class="icon-sparkle" style="width:12px;height:12px;"></i>
                <span>وفر ${discountPct}%</span>
              </span>
            ` : ""}
            ${book.isFree && canReadDigital ? `
              <span class="badge badge-success">
                <i data-lucide="gift"></i>
                <span>مجاني في تطبيق ${escapeHtml(appName)}</span>
              </span>
            ` : ""}
            ${isOutOfPaper ? `
              <span class="badge badge-warning">
                <i data-lucide="alert-circle"></i>
                <span>النسخة الورقية غير متوفرة حالياً</span>
              </span>
            ` : ""}
            ${readingFileMissing && !canBuyPaper ? `
              <span class="badge badge-warning">
                <i data-lucide="book-open"></i>
                <span>${READING_FILE_MISSING_LABEL}</span>
              </span>
            ` : ""}
          </div>

          <h1 style="font-size:clamp(1.45rem,2.8vw,1.82rem);line-height:1.3;">${escapeHtml(book.title)}</h1>

          <div>
            ${buildAuthorCapsuleHtml(book, { records: Store.authors, size: "lg", href: bookAuthorsList[0]?.id ? authorHref(bookAuthorsList[0].id) : "" })}
            ${bookAuthorsList.length > 1 ? `
              <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:10px;" aria-label="كل مؤلفي الكتاب">
                ${bookAuthorsList.map((a, i) => `
                  <a class="badge ${i === 0 ? "badge-brand" : "badge-neutral"}" href="${escapeHtml(authorHref(a.id))}" style="text-decoration:none;display:inline-flex;align-items:center;gap:6px;padding:5px 11px 5px 6px;">
                    <img src="${escapeHtml(authorAvatarSrc(a))}" alt="" loading="lazy" style="width:22px;height:22px;border-radius:50%;object-fit:cover;" />
                    <span>${escapeHtml(a.name)}${i === 0 ? " — المؤلف الرئيسي" : ""}</span>
                    ${isVerifiedBookAuthor(a) ? verifiedBadgeHtml() : ""}
                  </a>`).join("")}
              </div>` : ""}
          </div>

          <div class="stars-row">
            ${[1, 2, 3, 4, 5].map((n) => `
              <i data-lucide="star" style="${n <= Math.round(avgRating) ? "fill:var(--star-gold);" : "opacity:0.28;"}"></i>
            `).join("")}
            <strong class="tabular-nums" style="color:var(--ink-900);margin-right:4px;">${avgRating.toFixed(1)}</strong>
            <span class="text-muted tabular-nums" style="font-size:0.83rem;">(${totalReviews} تقييم)</span>
          </div>

          ${canBuyPaper ? `
            <div style="margin:2px 0;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;">
              <span class="tabular-nums" style="font-size:1.7rem;font-weight:800;color:var(--brand-text,#A3243A);">
                ${formatCurrency(book.paperPrice || 0, currency)}
              </span>
              ${hasDiscount ? `<span class="price-old" style="font-size:1rem;">${formatCurrency(book.oldPaperPrice, currency)}</span>` : ""}
            </div>
          ` : ""}

          <!-- أزرار الإجراء الرئيسية المحمية -->
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px;">
            ${canBuyPaper ? `
              <button type="button" class="btn btn-primary btn-lg" id="btn-detail-add-cart">
                <i data-lucide="shopping-bag"></i>
                <span>${escapeHtml(Store.labels.buyPaperBtn || "أضف الورقي للسلة")}</span>
              </button>
            ` : isOutOfPaper ? `
              <button type="button" class="btn btn-primary btn-lg" id="btn-stock-alert">
                <i data-lucide="bell-ring" class="icon-wiggle"></i>
                <span>أعلمني أول ما يتوفر تاني</span>
              </button>
            ` : ""}

            ${canReadDigital ? `
              <button type="button" class="btn ${canBuyPaper ? "btn-dark" : "btn-primary"} btn-lg" id="btn-detail-open-app">
                <i data-lucide="smartphone"></i>
                <span>${escapeHtml(Store.labels.readInAppBtn || `اقرأها رقمياً في تطبيق ${appName}`)}</span>
              </button>
            ` : ""}
          </div>

          <!-- بطاقات المواصفات بالأيقونات -->
          <div class="book-specs-grid">
            ${book.pagesCount ? `
              <div class="spec-pill">
                <i data-lucide="book-open"></i>
                <div><small>الصفحات</small><strong class="tabular-nums">${safeCount(book.pagesCount)} صفحة</strong></div>
              </div>
            ` : ""}
            ${book.publishYear ? `
              <div class="spec-pill">
                <i data-lucide="calendar"></i>
                <div><small>سنة الإصدار</small><strong class="tabular-nums">${escapeHtml(book.publishYear)}</strong></div>
              </div>
            ` : ""}
            ${canReadDigital ? `
              <div class="spec-pill">
                <i data-lucide="smartphone"></i>
                <div><small>معاينة تطبيق «${escapeHtml(appName)}»</small><strong>${book.isFree ? "100% مجاني" : `${safeCount(book.previewPercent ?? 10)}% مجاناً`}</strong></div>
              </div>
            ` : ""}
            ${book.isbn ? `
              <div class="spec-pill">
                <i data-lucide="barcode"></i>
                <div><small>ISBN</small><strong class="ltr-text">${escapeHtml(book.isbn)}</strong></div>
              </div>
            ` : ""}
          </div>
        </div>
      </div>

      <!-- النبذة والهاشتاجات التفاعلية -->
      <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--glass-border);">
        <h2 class="section-title" style="margin-bottom:8px;">
          <i data-lucide="align-right"></i>
          <span>نبذة عن الكتاب</span>
        </h2>
        <p style="white-space:pre-line;color:var(--text-secondary);line-height:1.88;">
          ${escapeHtml(stripEmoji(book.description) || "لسّه ما انضافتش نبذة للكتاب ده.")}
        </p>

        ${(book.tags || []).length > 0 ? `
          <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:14px;">
            ${book.tags.map((t) => `
              <button type="button" class="hashtag-btn" data-click-tag="${escapeHtml(t)}">
                <i data-lucide="hash" style="width:12px;height:12px;"></i>
                <span>${escapeHtml(t)}</span>
              </button>
            `).join("")}
          </div>
        ` : ""}
      </div>
    </section>

    <!-- عرض باقات الاشتراك الاحترافي داخل صفحة الكتاب (يظهر بأناقة لغير المشتركين) -->
    ${canReadDigital ? buildSubscriptionShowcaseHtml({
      eyebrow: `اقرأ هذا العمل وكافة مكتبتنا في تطبيق «${appName}»`,
      headline: `اشتراك واحد يفتح لك «${book.title}» وباقي الإصدارات الرقمية`,
      ctaLabel: "استكشف باقات الاشتراك"
    }) : ""}

    <!-- التقييمات (تقييم واحد فقط لكل مستخدم مع إمكانية التعديل) -->
    ${feature("store.section.reviews") ? `
      <section class="glass-card section-card">
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="star" class="icon-sparkle"></i>
            <span>التقييمات وآراء القراء</span>
          </h2>
          <button type="button" class="btn btn-primary btn-sm" id="btn-write-review">
            <i data-lucide="pen-line"></i>
            <span>${myExistingReview ? "عدّل تقييمك" : "قيّم الكتاب"}</span>
          </button>
        </div>

        <div class="rating-summary-box">
          <div class="rating-big-score">
            <strong>${avgRating.toFixed(1)}</strong>
            <div class="stars-row" style="justify-content:center;margin:4px 0;">
              ${[1, 2, 3, 4, 5].map((n) => `
                <i data-lucide="star" style="${n <= Math.round(avgRating) ? "fill:var(--star-gold);" : "opacity:0.28;"}"></i>
              `).join("")}
            </div>
            <small class="text-muted tabular-nums">${totalReviews} تقييم</small>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${starBuckets.map((b) => `
              <div class="rating-bar-row">
                <span class="tabular-nums" style="width:14px;font-weight:700;">${b.star}</span>
                <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${b.pct}%;"></div></div>
                <span class="text-muted tabular-nums" style="width:36px;text-align:left;">${b.pct}%</span>
              </div>
            `).join("")}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px;">
          ${reviews.length === 0 ? `
            <div class="empty-state" style="padding:20px 10px;">
              <i data-lucide="message-square-heart"></i>
              <p>لسّه مفيش تقييمات — خليك أول من يقيّم الكتاب.</p>
            </div>
          ` : reviews.map((r) => {
            const liked = Store.user && (r.likedBy || []).includes(Store.user.uid);
            const isMine = Store.user && r.userId === Store.user.uid;
            const reviewerIsVerifiedAuthor = isAuthorVerified(r.userEmail);
            return `
              <div style="padding:14px;border-radius:var(--r-card-sm,16px);background:var(--bg-paper-alt);border:1px solid var(--card-border);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                  <div>
                    <strong style="display:inline-flex;align-items:center;gap:5px;">
                      <i data-lucide="user-round" style="width:15px;height:15px;color:var(--brand-500);"></i>
                      <span>${escapeHtml(r.userName || "قارئ")}</span>
                      ${reviewerIsVerifiedAuthor ? verifiedBadgeHtml("مؤلف موثّق") : ""}
                    </strong>
                    <div class="stars-row" style="margin-top:3px;">
                      ${[1, 2, 3, 4, 5].map((n) => `
                        <i data-lucide="star" style="width:13px;height:13px;${n <= Number(r.rating || 5) ? "fill:var(--star-gold);" : "opacity:0.25;"}"></i>
                      `).join("")}
                    </div>
                  </div>
                  <small class="text-muted" style="display:inline-flex;align-items:center;gap:4px;">
                    <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                    <span>${formatDateArabic(r.updatedAt || r.createdAt)}</span>
                  </small>
                </div>
                ${r.text ? `<p style="font-size:0.9rem;color:var(--text-secondary);line-height:1.75;">${escapeHtml(r.text)}</p>` : ""}
                <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">
                  <button type="button" class="btn btn-ghost btn-sm" data-like-rev="${escapeHtml(r.id)}">
                    <i data-lucide="thumbs-up" style="${liked ? "color:var(--brand-500);" : ""}"></i>
                    <span>مفيد (${safeCount(r.likesCount)})</span>
                  </button>
                  ${isMine ? `
                    <button type="button" class="btn btn-danger btn-sm" data-del-rev="${escapeHtml(r.id)}" aria-label="حذف التقييم">
                      <i data-lucide="trash-2"></i>
                      <span>حذف</span>
                    </button>
                  ` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </section>

      <!-- التعليقات المتشعبة المفتوحة -->
      <section class="glass-card section-card">
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="message-circle"></i>
            <span>النقاش والتعليقات (${comments.length})</span>
          </h2>
        </div>

        <div class="form-group" style="margin-bottom:14px;">
          <label class="form-label" for="new-comment-text">
            <i data-lucide="pen-line"></i>
            <span>شارك برأيك في الكتاب</span>
          </label>
          <textarea id="new-comment-text" class="form-control" placeholder="${Store.user ? "اكتب رأيك أو استفسارك وناقش القراء..." : "سجّل دخولك عشان تشارك برأيك وترد على القراء..."}"></textarea>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-post-comment">
              <i data-lucide="send"></i>
              <span>انشر التعليق</span>
            </button>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${topComments.length === 0 ? `
            <div class="empty-state" style="padding:18px 10px;">
              <i data-lucide="messages-square"></i>
              <p>لسّه مفيش تعليقات هنا — افتح باب النقاش.</p>
            </div>
          ` : topComments.map((c) => renderCommentNode(c, repliesMap.get(c.id) || [])).join("")}
        </div>
      </section>
    ` : ""}

    ${bookContracts.length > 0 ? `
      <section class="glass-card section-card">
        <div class="section-header" style="margin-bottom:10px;">
          <h2 class="section-title"><i data-lucide="file-signature"></i><span>تعاقدات مرتبطة بهذا الكتاب</span></h2>
        </div>
        <div class="contract-chips">
          ${bookContracts.map((c) => `<a class="contract-chip" href="${escapeHtml(contractHref(c.id))}"><i data-lucide="file-signature"></i><span>${escapeHtml(c.title || "إعلان تعاقد")}</span></a>`).join("")}
        </div>
      </section>
    ` : ""}

    <!-- أعمال ممكن تعجبك -->
    ${similarBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="sparkles" class="icon-sparkle"></i>
            <span>${escapeHtml(Store.labels.similarBooksTitle || "أعمال ممكن تعجبك")}</span>
          </h2>
        </div>
        <div class="books-grid ${Store.viewMode === "shelf" ? "shelf-mode" : ""}">
          ${similarBooks.map(buildBookCardHtml).join("")}
        </div>
      </section>
    ` : ""}
  `;

  // ربط تفاعلات 360° والبطاقات والأزرار
  bind3DBookInteractions(container);
  bindBookCardEvents(container, ctx);

  container.querySelectorAll("[data-click-tag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigate(`catalog?tag=${encodeURIComponent(btn.getAttribute("data-click-tag"))}`);
    });
  });

  container.querySelectorAll("[data-go]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.getAttribute("data-go")));
  });

  const addCartBtn = container.querySelector("#btn-detail-add-cart");
  addCartBtn?.addEventListener("click", () => executeAddBookToCart(addCartBtn));

  const alertBtn = container.querySelector("#btn-stock-alert");
  alertBtn?.addEventListener("click", () => {
    runButtonAction(
      alertBtn,
      async () => {
        const res = await registerStockAlert(book);
        if (res?.requiresLogin) {
          promptLogin("سجّل دخولك عشان نقدر نبلغك أول ما تتوفر النسخة الورقية.");
          return { requiresLogin: true };
        }
        if (res?.busy) return false;
        showToast("سجّلنا طلبك! أول ما يتوفر الكتاب هنبلغك على طول.", "success");
        return true;
      },
      { loadingText: "جاري التسجيل...", doneText: "تم تسجيل التنبيه", doneIcon: "bell-check" }
    );
  });

  container.querySelector("#btn-detail-open-app")?.addEventListener("click", () => triggerSmartDeepLink(book));

  container.querySelector("#btn-write-review")?.addEventListener("click", () => {
    if (!Store.user) return promptLogin("تقييم الكتب متاح للمسجلين فقط — سجّل دخولك بجوجل في ثانية.");
    openStrictReviewModal(book, myExistingReview, reviews, rerenderSameBook);
  });

  // الإعجاب بتقييم (محمي ضد النقر المزدوج لمنع تضاعف العداد)
  container.querySelectorAll("[data-like-rev]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!Store.user) return promptLogin("سجّل دخولك عشان تتفاعل مع التقييمات.");
      const rId = btn.getAttribute("data-like-rev");
      const r = reviews.find((x) => x.id === rId);
      const already = (r?.likedBy || []).includes(Store.user.uid);

      runButtonAction(
        btn,
        async () => {
          await updateDoc(doc(db, "reviews", rId), {
            likedBy: already ? arrayRemove(Store.user.uid) : arrayUnion(Store.user.uid),
            likesCount: increment(already ? -1 : 1)
          });
          setTimeout(rerenderSameBook, 240);
          return true;
        },
        {
          loadingText: "",
          doneText: already ? "تم" : "أُضيف",
          doneIcon: "thumbs-up",
          doneDuration: 450,
          burst: !already,
          restoreAfter: false
        }
      );
    });
  });

  // حذف تقييم مع نافذة تأكيد وقفل للزر
  container.querySelectorAll("[data-del-rev]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({
        title: "حذف تقييمك",
        message: "هل أنت متأكد من حذف تقييمك لهذا الكتاب؟",
        confirmText: "نعم، احذف التقييم",
        danger: true
      });
      if (!ok) return;

      const rId = btn.getAttribute("data-del-rev");
      runButtonAction(
        btn,
        async () => {
          await deleteDoc(doc(db, "reviews", rId));
          await recalcBookRating(book, reviews.filter((x) => x.id !== rId));
          showToast("تم حذف تقييمك بنجاح.", "success");
          rerenderSameBook();
          return true;
        },
        { loadingText: "جاري الحذف...", doneText: "تم الحذف", burst: false, restoreAfter: false }
      );
    });
  });

  // نشر تعليق جديد مع نافذة تأكيد وقفل كامل لمنع التكرار في Firestore
  const postCommentBtn = container.querySelector("#btn-post-comment");
  postCommentBtn?.addEventListener("click", async () => {
    if (!Store.user) return promptLogin("سجّل دخولك عشان تشارك في النقاش.");
    const textEl = container.querySelector("#new-comment-text");
    const text = textEl.value.trim();
    if (!text) return showToast("اكتب تعليقك الأول.", "warning");

    const ok = await confirmAction({
      title: "نشر التعليق",
      message: "هل أنت متأكد من نشر هذا التعليق في صفحة الكتاب؟",
      confirmText: "نعم، انشر التعليق",
      icon: "send"
    });
    if (!ok) return;

    runButtonAction(
      postCommentBtn,
      async () => {
        await addDoc(collection(db, "comments"), {
          bookId: book.id,
          parentId: null,
          userId: Store.user.uid,
          userEmail: (Store.user.email || "").toLowerCase(),
          userName: Store.linkedAuthor?.name || Store.user.displayName || "قارئ",
          isVerifiedAuthor: isStrictlyVerifiedAuthor(Store.linkedAuthor),
          text,
          likesCount: 0,
          likedBy: [],
          repliesCount: 0,
          createdAt: serverTimestamp()
        });
        textEl.value = "";
        showToast("تم نشر تعليقك بنجاح.", "success");
        setTimeout(rerenderSameBook, 450);
        return true;
      },
      { loadingText: "جاري النشر...", doneText: "تم النشر", restoreAfter: false }
    );
  });

  // الرد على تعليق مع تأكيد وقفل ضد التكرار
  container.querySelectorAll("[data-reply-cm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!Store.user) return promptLogin("سجّل دخولك عشان تقدر ترد.");
      const parentId = btn.getAttribute("data-reply-cm");

      openModal({
        title: "اكتب ردك على التعليق",
        icon: "corner-down-left",
        bodyHtml: `
          <div class="form-group">
            <label class="form-label" for="cm-reply-txt">
              <i data-lucide="message-circle"></i>
              <span>نص الرد</span>
            </label>
            <textarea id="cm-reply-txt" class="form-control" placeholder="اكتب ردك هنا..."></textarea>
          </div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-ghost" id="cm-r-c">
            <i data-lucide="x"></i><span>إلغاء</span>
          </button>
          <button type="button" class="btn btn-primary" id="cm-r-s">
            <i data-lucide="send"></i><span>إرسال الرد</span>
          </button>
        `
      });

      document.getElementById("cm-r-c").onclick = closeModal;
      const sendReplyBtn = document.getElementById("cm-r-s");
      sendReplyBtn.onclick = async () => {
        const text = document.getElementById("cm-reply-txt").value.trim();
        if (!text) return showToast("اكتب ردك الأول.", "warning");

        const ok = await confirmAction({
          title: "نشر الرد",
          message: "هل أنت متأكد من إرسال هذا الرد؟",
          confirmText: "نعم، أرسل الرد",
          icon: "corner-down-left"
        });
        if (!ok) return;

        runButtonAction(
          sendReplyBtn,
          async () => {
            await addDoc(collection(db, "comments"), {
              bookId: book.id,
              parentId,
              userId: Store.user.uid,
              userEmail: (Store.user.email || "").toLowerCase(),
              userName: Store.linkedAuthor?.name || Store.user.displayName || "قارئ",
              isVerifiedAuthor: isStrictlyVerifiedAuthor(Store.linkedAuthor),
              text,
              likesCount: 0,
              likedBy: [],
              createdAt: serverTimestamp()
            });
            await updateDoc(doc(db, "comments", parentId), { repliesCount: increment(1) }).catch(() => {});
            closeModal();
            showToast("تمت إضافة ردك بنجاح.", "success");
            rerenderSameBook();
            return true;
          },
          { loadingText: "جاري الإرسال...", doneText: "تم الإرسال", restoreAfter: false }
        );
      };
    });
  });

  // الإعجاب بتعليق (محمي ضد النقر المزدوج)
  container.querySelectorAll("[data-like-cm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!Store.user) return promptLogin("سجّل دخولك عشان تتفاعل.");
      const cId = btn.getAttribute("data-like-cm");
      const c = comments.find((x) => x.id === cId);
      const already = (c?.likedBy || []).includes(Store.user.uid);

      runButtonAction(
        btn,
        async () => {
          await updateDoc(doc(db, "comments", cId), {
            likedBy: already ? arrayRemove(Store.user.uid) : arrayUnion(Store.user.uid),
            likesCount: increment(already ? -1 : 1)
          });
          setTimeout(rerenderSameBook, 240);
          return true;
        },
        {
          loadingText: "",
          doneText: already ? "تم" : "أُضيف",
          doneIcon: "thumbs-up",
          doneDuration: 450,
          burst: !already,
          restoreAfter: false
        }
      );
    });
  });

  // حذف تعليق أو رد مع تأكيد وقفل
  container.querySelectorAll("[data-del-cm]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({
        title: "حذف التعليق",
        message: "هل أنت متأكد من حذف هذا التعليق نهائياً؟",
        confirmText: "نعم، احذف",
        danger: true
      });
      if (!ok) return;

      const cId = btn.getAttribute("data-del-cm");
      runButtonAction(
        btn,
        async () => {
          await deleteDoc(doc(db, "comments", cId));
          showToast("تم حذف التعليق.", "success");
          rerenderSameBook();
          return true;
        },
        { loadingText: "جاري الحذف...", doneText: "تم الحذف", burst: false, restoreAfter: false }
      );
    });
  });

  refreshIcons(container);

  if (autoOpenApp && canReadDigital) triggerSmartDeepLink(book);
}

function renderCommentNode(c, replies) {
  const liked = Store.user && (c.likedBy || []).includes(Store.user.uid);
  const mine = Store.user && c.userId === Store.user.uid;
  const verified = isAuthorVerified(c.userEmail);

  return `
    <div style="padding:14px;border-radius:var(--r-card-sm,16px);background:var(--bg-paper-alt);border:1px solid var(--card-border);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
        <strong style="display:inline-flex;align-items:center;gap:5px;">
          <i data-lucide="user-round" style="width:15px;height:15px;color:var(--brand-500);"></i>
          <span>${escapeHtml(c.userName || "قارئ")}</span>
          ${verified ? verifiedBadgeHtml("مؤلف موثّق لدى الدار") : ""}
        </strong>
        <small class="text-muted" style="display:inline-flex;align-items:center;gap:4px;">
          <i data-lucide="calendar" style="width:12px;height:12px;"></i>
          <span>${formatDateArabic(c.createdAt)}</span>
        </small>
      </div>
      <p style="font-size:0.9rem;color:var(--text-secondary);line-height:1.75;">${escapeHtml(c.text || "")}</p>
      <div style="display:flex;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
        <button type="button" class="btn btn-ghost btn-sm" data-like-cm="${escapeHtml(c.id)}">
          <i data-lucide="thumbs-up" style="${liked ? "color:var(--brand-500);" : ""}"></i>
          <span class="tabular-nums">${safeCount(c.likesCount)}</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" data-reply-cm="${escapeHtml(c.id)}">
          <i data-lucide="corner-down-left"></i>
          <span>رد</span>
        </button>
        ${mine ? `
          <button type="button" class="btn btn-danger btn-sm" data-del-cm="${escapeHtml(c.id)}" aria-label="حذف التعليق">
            <i data-lucide="trash-2"></i>
          </button>
        ` : ""}
      </div>

      ${replies.length > 0 ? `
        <div style="margin-top:10px;padding-right:14px;border-right:2px solid var(--brand-soft);display:flex;flex-direction:column;gap:8px;">
          ${replies.map((rep) => {
            const repMine = Store.user && rep.userId === Store.user.uid;
            const repVer = isAuthorVerified(rep.userEmail);
            return `
              <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-paper);border:1px solid var(--glass-border);">
                <div style="display:flex;justify-content:space-between;font-size:0.84rem;gap:8px;">
                  <strong style="display:inline-flex;align-items:center;gap:5px;">
                    <i data-lucide="corner-down-left" style="width:13px;height:13px;color:var(--brand-500);"></i>
                    <span>${escapeHtml(rep.userName || "قارئ")}</span>
                    ${repVer ? verifiedBadgeHtml("مؤلف موثّق لدى الدار") : ""}
                  </strong>
                  <small class="text-muted">${formatDateArabic(rep.createdAt)}</small>
                </div>
                <p style="font-size:0.87rem;color:var(--text-secondary);margin-top:4px;line-height:1.7;">${escapeHtml(rep.text || "")}</p>
                ${repMine ? `
                  <button type="button" class="btn btn-danger btn-sm" style="margin-top:6px;" data-del-cm="${escapeHtml(rep.id)}" aria-label="حذف الرد">
                    <i data-lucide="trash-2"></i>
                  </button>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

/**
 * تقييم صارم: وثيقة واحدة فقط لكل مستخدم لكل كتاب بمعرّف bookId_uid
 */
function openStrictReviewModal(book, existingMine, allReviews, onDone) {
  let stars = existingMine?.rating || 5;

  openModal({
    title: existingMine ? `عدّل تقييمك لـ «${book.title}»` : `قيّم «${book.title}»`,
    icon: "star",
    bodyHtml: `
      <div style="text-align:center;padding:6px 0;">
        <p class="text-muted" style="margin-bottom:10px;font-size:0.88rem;">التقييم متاح مرة واحدة لكل كتاب (وتقدر تعدّله في أي وقت):</p>
        <div style="display:inline-flex;gap:8px;">
          ${[1, 2, 3, 4, 5].map((n) => `
            <button type="button" class="icon-only-btn" data-p-star="${n}" aria-label="${n} نجوم" style="color:var(--star-gold);">
              <i data-lucide="star"></i>
            </button>
          `).join("")}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="rev-strict-txt">
          <i data-lucide="pen-line"></i>
          <span>رأيك في الكتاب (اختياري)</span>
        </label>
        <textarea id="rev-strict-txt" class="form-control" placeholder="اكتب انطباعك عن القصة والأسلوب...">${escapeHtml(existingMine?.text || "")}</textarea>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-rs-c">
        <i data-lucide="x"></i><span>إلغاء</span>
      </button>
      <button type="button" class="btn btn-primary" id="btn-rs-s">
        <i data-lucide="check"></i><span>${existingMine ? "حفظ التعديل" : "نشر التقييم"}</span>
      </button>
    `
  });

  const paint = () => {
    document.querySelectorAll("[data-p-star]").forEach((btn) => {
      const n = Number(btn.getAttribute("data-p-star"));
      const icon = btn.querySelector("svg, i");
      if (icon) icon.style.fill = n <= stars ? "var(--star-gold)" : "none";
      btn.style.opacity = n <= stars ? "1" : "0.4";
    });
  };
  paint();

  document.querySelectorAll("[data-p-star]").forEach((btn) => {
    btn.addEventListener("click", () => {
      stars = Number(btn.getAttribute("data-p-star"));
      paint();
      triggerActionBurst(btn, "#D97706");
    });
  });

  document.getElementById("btn-rs-c").onclick = closeModal;
  const saveRevBtn = document.getElementById("btn-rs-s");
  saveRevBtn.onclick = async () => {
    const ok = await confirmAction({
      title: existingMine ? "حفظ تعديل التقييم" : "نشر التقييم",
      message: `تأكيد ${existingMine ? "تحديث" : "نشر"} تقييمك بـ ${stars} من 5 نجوم لكتاب «${book.title}»؟`,
      confirmText: existingMine ? "نعم، احفظ التعديل" : "نعم، انشر التقييم",
      icon: "star"
    });
    if (!ok) return;

    runButtonAction(
      saveRevBtn,
      async () => {
        const reviewId = `${book.id}_${Store.user.uid}`;
        const text = document.getElementById("rev-strict-txt").value.trim();

        await setDoc(
          doc(db, "reviews", reviewId),
          {
            bookId: book.id,
            bookTitle: book.title,
            userId: Store.user.uid,
            userEmail: (Store.user.email || "").toLowerCase(),
            userName: Store.linkedAuthor?.name || Store.user.displayName || "قارئ",
            rating: stars,
            text,
            likesCount: existingMine?.likesCount || 0,
            likedBy: existingMine?.likedBy || [],
            updatedAt: serverTimestamp(),
            ...(existingMine ? {} : { createdAt: serverTimestamp() })
          },
          { merge: true }
        );

        const nextList = existingMine
          ? allReviews.map((r) => (r.id === reviewId ? { ...r, rating: stars } : r))
          : [...allReviews, { id: reviewId, rating: stars }];
        await recalcBookRating(book, nextList);

        closeModal();
        showToast(existingMine ? "تم تحديث تقييمك بنجاح." : "شكراً على تقييمك.", "success");
        onDone();
        return true;
      },
      { loadingText: "جاري الحفظ...", doneText: "تم الحفظ", restoreAfter: false }
    );
  };
}

async function recalcBookRating(book, list) {
  const count = list.length;
  const sum = list.reduce((a, r) => a + Number(r.rating || 5), 0);
  const avg = count > 0 ? Number((sum / count).toFixed(2)) : 0;
  book.ratingCount = count;
  book.ratingSum = sum;
  book.ratingAvg = avg;
  await updateDoc(doc(db, "books", book.id), { ratingCount: count, ratingSum: sum, ratingAvg: avg }).catch(() => {});
}

async function shareBookLink(book, url, triggerBtn = null) {
  if (triggerBtn?.dataset.busy === "1") return;
  if (triggerBtn) {
    triggerBtn.dataset.busy = "1";
    triggerBtn.disabled = true;
    triggerBtn.setAttribute("aria-busy", "true");
  }
  try {
    if (navigator.share) {
      await navigator.share({ title: book.title, text: `شوف كتاب «${book.title}» من ${Store.labels.siteName}`, url });
      return;
    }
    if (!navigator.clipboard?.writeText) throw new Error("unavailable");
    await navigator.clipboard.writeText(url);
    if (triggerBtn) triggerActionBurst(triggerBtn, "#16A34A");
    showToast("تم نسخ رابط الكتاب، تقدر تشاركه دلوقتي.", "success");
  } catch (err) {
    if (err?.name === "AbortError") return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("unavailable");
      await navigator.clipboard.writeText(url);
      if (triggerBtn) triggerActionBurst(triggerBtn, "#16A34A");
      showToast("تم نسخ رابط الكتاب، تقدر تشاركه دلوقتي.", "success");
    } catch (_) {
      showToast("تعذر نسخ رابط الكتاب تلقائياً.", "warning", 3000);
    }
  } finally {
    if (triggerBtn) {
      delete triggerBtn.dataset.busy;
      triggerBtn.disabled = false;
      triggerBtn.removeAttribute("aria-busy");
    }
  }
}
