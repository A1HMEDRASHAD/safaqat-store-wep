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
  isAuthorVerified
} from "../core/store.js";
import { getSimilarBooks } from "../core/recommendations.js";
import { buildBookCardHtml, bindBookCardEvents } from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  openModal,
  closeModal,
  confirmAction,
  formatCurrency,
  formatDateArabic,
  updateSeoMeta,
  verifiedBadgeHtml,
  build3DBookHtml,
  bind3DBookInteractions
} from "../core/ui.js";

function triggerSmartDeepLink(book) {
  const links = Store.settings.appLinks || {};
  const scheme = (links.deepLinkScheme || "safaqat://").replace(/\/+$/, "");
  const deepUrl = `${scheme}/book/${encodeURIComponent(book.id)}`;
  const appName = Store.labels.appName || "ص";

  const showInstallModal = () => {
    const btns = [];
    if (links.googlePlayEnabled && links.googlePlayUrl) {
      btns.push(`<a href="${escapeHtml(links.googlePlayUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-block"><i data-lucide="smartphone"></i><span>تثبيت من Google Play</span></a>`);
    }
    if (links.appGalleryEnabled && links.appGalleryUrl) {
      btns.push(`<a href="${escapeHtml(links.appGalleryUrl)}" target="_blank" rel="noopener" class="btn btn-dark btn-block"><i data-lucide="store"></i><span>تثبيت من المتجر البديل</span></a>`);
    }
    if (links.directApkEnabled && links.directApkUrl) {
      btns.push(`<a href="${escapeHtml(links.directApkUrl)}" target="_blank" rel="noopener" class="btn btn-ghost btn-block"><i data-lucide="download"></i><span>تحميل مباشر (APK)</span></a>`);
    }

    openModal({
      title: `اقرأ «${book.title}» في تطبيق ${appName}`,
      icon: "smartphone",
      bodyHtml: `
        <p class="text-muted">
          النسخة الرقمية محمية وتُفتح داخل تطبيق «${escapeHtml(appName)}» فقط (بمعاينة مجانية ${book.isFree ? "كاملة" : `${book.previewPercent ?? 10}%`} للزوار). لو التطبيق عندك افتحه مباشرة، أو ثبّته من هنا:
        </p>
        <a href="${escapeHtml(deepUrl)}" class="btn btn-primary btn-block">
          <i data-lucide="external-link"></i><span>فتح الكتاب داخل تطبيق «${escapeHtml(appName)}»</span>
        </a>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">
          ${btns.length > 0 ? btns.join("") : `<div class="badge badge-neutral" style="justify-content:center;padding:10px;">روابط التحميل هتتوفر فور إطلاق التطبيق.</div>`}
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
  const book = await ensureBookById(id);

  if (!book) {
    container.innerHTML = `
      <div class="glass-card empty-state">
        <i data-lucide="book-x"></i>
        <p>ملقيناش الكتاب ده، يمكن اتنقل أو اتمسح.</p>
        <button type="button" class="btn btn-primary" style="margin-top:12px;" data-back-cat>رجوع للمكتبة</button>
      </div>
    `;
    container.querySelector("[data-back-cat]")?.addEventListener("click", () => navigate("catalog"));
    refreshIcons(container);
    return;
  }

  recordInterestSignal(book);
  if (Store.user) updateDoc(doc(db, "books", book.id), { viewsCount: increment(1) }).catch(() => {});

  const currency = Store.settings.currency || "ر.س";
  const vis = Store.settings.visibility || {};
  const appName = Store.labels.appName || "ص";
  const canBuyPaper =
    vis.paperBooks !== false &&
    (book.availability === "both" || book.availability === "paper_only" || !book.availability) &&
    Number(book.paperStock ?? 1) > 0;
  const canReadDigital = vis.ebooks !== false && book.availability !== "paper_only";
  const isOutOfPaper = book.availability === "paper_out_of_stock" || (book.availability !== "ebook_only" && Number(book.paperStock ?? 1) <= 0);
  const hasDiscount = book.oldPaperPrice && Number(book.oldPaperPrice) > Number(book.paperPrice || 0);
  const discountPct = hasDiscount ? Math.round(((book.oldPaperPrice - book.paperPrice) / book.oldPaperPrice) * 100) : 0;

  // حقن وسوم SEO وبنية المنتج الرسمية لمحركات البحث ويوتيوب (Product + Book)
  const shareBase = (Store.settings.appLinks?.webBaseUrl || window.location.origin + window.location.pathname).replace(/\/+$/, "");
  const canonicalUrl = `${shareBase}/?p=book&id=${encodeURIComponent(book.id)}`;

  updateSeoMeta({
    title: `${book.title} — ${book.authorName || ""} | ${Store.labels.siteName}`,
    description: (book.description || `اطلب كتاب ${book.title} من ${Store.labels.siteName}`).slice(0, 155),
    image: book.coverUrl || Store.branding.ogImageUrl || "./assets/icon-512.png",
    ogType: "product",
    price: canBuyPaper ? (book.paperPrice || 0) : "",
    availability: canBuyPaper ? "in stock" : "out of stock",
    canonicalUrl,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": ["Book", "Product"],
      name: book.title,
      author: { "@type": "Person", name: book.authorName || "" },
      isbn: book.isbn || undefined,
      numberOfPages: book.pagesCount || undefined,
      image: book.coverUrl ? [book.coverUrl] : undefined,
      description: book.description || undefined,
      brand: { "@type": "Brand", name: Store.labels.siteName },
      aggregateRating: Number(book.ratingCount || 0) > 0 ? {
        "@type": "AggregateRating",
        ratingValue: Number(book.ratingAvg || 5),
        reviewCount: Number(book.ratingCount || 1)
      } : undefined,
      offers: canBuyPaper ? {
        "@type": "Offer",
        url: canonicalUrl,
        priceCurrency: "SAR",
        price: Number(book.paperPrice || 0),
        availability: "https://schema.org/InStock"
      } : undefined
    }
  });

  // جلب التقييمات والتعليقات عند فتح الكتاب فقط (Lazy)
  const [revSnap, comSnap] = await Promise.all([
    getDocs(query(collection(db, "reviews"), where("bookId", "==", book.id))).catch(() => ({ docs: [] })),
    getDocs(query(collection(db, "comments"), where("bookId", "==", book.id))).catch(() => ({ docs: [] }))
  ]);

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
  const authorVerified = isAuthorVerified(book.authorId) || isAuthorVerified(book.authorEmail);

  // تحويل الشريط السفلي العائم لأدوات صفحة الكتاب (Contextual Morphing Dock)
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
      onClick: async () => {
        await addToCart({
          id: book.id,
          type: "book",
          title: book.title,
          unitPrice: book.paperPrice || 0,
          image: book.coverUrl || "",
          qty: 1
        });
        showToast(`ضفنا «${book.title}» لسلتك!`, "success");
      }
    });
  } else if (isOutOfPaper) {
    dockActions.push({
      id: "alert",
      icon: "bell",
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
      label: "المفضلة",
      onClick: async () => {
        const res = await toggleFavoriteBook(book.id);
        if (res.requiresLogin) return promptLogin("سجّل دخولك عشان تحفظ الكتاب في المفضلة.");
        showToast(res.added ? "اتحفظ في المفضلة!" : "اتشال من المفضلة.", "info");
        render(container, ctx);
      }
    },
    {
      id: "share",
      icon: "share-2",
      label: "مشاركة",
      onClick: () => shareBookLink(book, canonicalUrl)
    }
  );
  setContextualDock?.(dockActions);

  // توزيع النجوم
  const totalReviews = reviews.length;
  const avgRating = totalReviews > 0
    ? reviews.reduce((s, r) => s + Number(r.rating || 5), 0) / totalReviews
    : Number(book.ratingAvg || 0);
  const starBuckets = [5, 4, 3, 2, 1].map((star) => {
    const cnt = reviews.filter((r) => Math.round(Number(r.rating || 5)) === star).length;
    return { star, pct: totalReviews > 0 ? Math.round((cnt / totalReviews) * 100) : 0 };
  });

  // تنظيم التعليقات المتشعبة
  const topComments = comments.filter((c) => !c.parentId);
  const repliesMap = new Map();
  comments.filter((c) => c.parentId).forEach((rep) => {
    if (!repliesMap.has(rep.parentId)) repliesMap.set(rep.parentId, []);
    repliesMap.get(rep.parentId).push(rep);
  });

  const similarBooks = getSimilarBooks(book, 6);
  const promoPkg = Store.packages.find((p) => p.isPopular) || Store.packages[0] || null;
  const showSubAd = !isVipSubscriber() && Store.settings.siteSubscriptionSalesEnabled !== false && promoPkg && canReadDigital;

  container.innerHTML = `
    <!-- البطاقة الفاخرة للكتاب: 360° يميناً + البيانات مرتبة يساراً وأسفل -->
    <section class="glass-card section-card">
      <div class="book-detail-hero">
        <!-- الكتاب ثلاثي الأبعاد 360° بالغلاف الخلفي والنقوش المتحركة -->
        <div>
          ${build3DBookHtml(book, { compact: false, showHint: true })}
        </div>

        <!-- البيانات الأساسية على يسار الكتاب -->
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${book.category ? `<span class="badge badge-brand">${escapeHtml(book.category)}</span>` : ""}
            ${book.branchName ? `<span class="badge badge-neutral">${escapeHtml(book.branchName)}</span>` : ""}
            ${hasDiscount ? `<span class="discount-ribbon-anim">وفر ${discountPct}%</span>` : ""}
            ${book.isFree ? `<span class="badge badge-success">مجاني في تطبيق ${escapeHtml(appName)}</span>` : ""}
            ${isOutOfPaper ? `<span class="badge badge-warning">الورقي خلص حالياً</span>` : ""}
          </div>

          <h1 style="font-size:1.72rem;line-height:1.3;">${escapeHtml(book.title)}</h1>

          <div>
            <button type="button" class="link-btn" id="btn-go-author" style="font-size:1rem;color:var(--brand-600);display:inline-flex;align-items:center;gap:6px;">
              <i data-lucide="feather" style="width:16px;height:16px;"></i>
              <span>${escapeHtml(book.authorName || "مؤلف الدار")}</span>
              ${authorVerified ? verifiedBadgeHtml() : ""}
            </button>
          </div>

          <div class="stars-row">
            ${[1, 2, 3, 4, 5].map((n) => `
              <i data-lucide="star" style="${n <= Math.round(avgRating) ? "fill:var(--star-gold);" : "opacity:0.28;"}"></i>
            `).join("")}
            <strong style="color:var(--ink-900);margin-right:4px;">${avgRating.toFixed(1)}</strong>
            <span class="text-muted" style="font-size:0.83rem;">(${totalReviews} تقييم)</span>
          </div>

          ${canBuyPaper ? `
            <div style="margin:4px 0;">
              <span style="font-size:1.65rem;font-weight:800;color:var(--brand-600);">
                ${formatCurrency(book.paperPrice || 0, currency)}
              </span>
              ${hasDiscount ? `<span class="price-old" style="font-size:1rem;">${formatCurrency(book.oldPaperPrice, currency)}</span>` : ""}
            </div>
          ` : ""}

          <!-- أزرار الإجراء المباشرة -->
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px;">
            ${canBuyPaper ? `
              <button type="button" class="btn btn-primary btn-lg" id="btn-detail-add-cart">
                <i data-lucide="shopping-bag"></i>
                <span>${escapeHtml(Store.labels.buyPaperBtn || "أضف الورقي للسلة")}</span>
              </button>
            ` : isOutOfPaper ? `
              <button type="button" class="btn btn-primary" id="btn-stock-alert">
                <i data-lucide="bell-ring"></i>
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

          <!-- بطاقات المواصفات -->
          <div class="book-specs-grid">
            ${book.pagesCount ? `<div class="spec-pill"><small>الصفحات</small><strong>${book.pagesCount} صفحة</strong></div>` : ""}
            ${book.publishYear ? `<div class="spec-pill"><small>سنة الإصدار</small><strong>${book.publishYear}</strong></div>` : ""}
            ${canReadDigital ? `<div class="spec-pill"><small>معاينة تطبيق «${escapeHtml(appName)}»</small><strong>${book.isFree ? "100% مجاني" : `${book.previewPercent ?? 10}% مجاناً`}</strong></div>` : ""}
            ${book.isbn ? `<div class="spec-pill"><small>ISBN</small><strong class="ltr-text">${escapeHtml(book.isbn)}</strong></div>` : ""}
          </div>
        </div>
      </div>

      <!-- النبذة والهاشتاجات الفعّالة القابلة للنقر -->
      <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--glass-border);">
        <h2 class="section-title" style="margin-bottom:8px;">
          <i data-lucide="align-right"></i>
          <span>نبذة عن الكتاب</span>
        </h2>
        <p style="white-space:pre-line;color:var(--text-secondary);line-height:1.85;">
          ${escapeHtml(book.description || "لسّه ما نضفتش نبذة للكتاب ده.")}
        </p>

        ${(book.tags || []).length > 0 ? `
          <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:14px;">
            ${book.tags.map((t) => `
              <button type="button" class="hashtag-btn" data-click-tag="${escapeHtml(t)}"># ${escapeHtml(t)}</button>
            `).join("")}
          </div>
        ` : ""}
      </div>
    </section>

    <!-- إعلان أنيق غير مزعج لباقات الاشتراك داخل صفحة الكتاب -->
    ${showSubAd ? `
      <section class="glass-card section-card vip-shimmer-card" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:12px;flex:1;min-width:230px;">
          <div style="width:48px;height:48px;border-radius:15px;background:var(--vip-gold-soft);color:var(--vip-gold);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <i data-lucide="crown"></i>
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong>اقرأ الكتاب ده وكل مكتبتنا في تطبيق «${escapeHtml(appName)}»!</strong>
              <span class="badge badge-vip">${escapeHtml(promoPkg.name)}</span>
            </div>
            <p class="text-muted" style="font-size:0.85rem;margin-top:2px;">
              ${escapeHtml(promoPkg.promoTagline || `اشترك دلوقتي بسعر ${formatCurrency(promoPkg.price, currency)} فقط لمدة ${promoPkg.durationDays} يوم.`)}
            </p>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-book-sub-ad">
          <span>شوف الباقات واشترك</span>
          <i data-lucide="arrow-left"></i>
        </button>
      </section>
    ` : ""}

    <!-- التقييمات (قاعدة صارمة: تقييم واحد فقط لكل مستخدم مع إمكانية التعديل) -->
    ${vis.reviews !== false ? `
      <section class="glass-card section-card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="star"></i><span>التقييمات وآراء القراء</span></h2>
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
            <small class="text-muted">${totalReviews} تقييم</small>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${starBuckets.map((b) => `
              <div class="rating-bar-row">
                <span style="width:14px;font-weight:700;">${b.star}</span>
                <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${b.pct}%;"></div></div>
                <span class="text-muted" style="width:34px;text-align:left;">${b.pct}%</span>
              </div>
            `).join("")}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px;">
          ${reviews.length === 0 ? `<p class="text-muted" style="text-align:center;padding:10px;">لسّه مفيش تقييمات — خليك أول من يقيّم الكتاب!</p>` : reviews.map((r) => {
            const liked = Store.user && (r.likedBy || []).includes(Store.user.uid);
            const isMine = Store.user && r.userId === Store.user.uid;
            const reviewerIsVerifiedAuthor = isAuthorVerified(r.userEmail);
            return `
              <div style="padding:13px;border-radius:var(--radius-md);background:rgba(255,255,255,0.78);border:1px solid var(--glass-border);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
                  <div>
                    <strong style="display:inline-flex;align-items:center;gap:5px;">
                      <span>${escapeHtml(r.userName || "قارئ")}</span>
                      ${reviewerIsVerifiedAuthor ? verifiedBadgeHtml("مؤلف موثّق") : ""}
                    </strong>
                    <div class="stars-row" style="margin-top:2px;">
                      ${[1, 2, 3, 4, 5].map((n) => `
                        <i data-lucide="star" style="width:13px;height:13px;${n <= Number(r.rating || 5) ? "fill:var(--star-gold);" : "opacity:0.25;"}"></i>
                      `).join("")}
                    </div>
                  </div>
                  <small class="text-muted">${formatDateArabic(r.updatedAt || r.createdAt)}</small>
                </div>
                ${r.text ? `<p style="font-size:0.9rem;color:var(--text-secondary);">${escapeHtml(r.text)}</p>` : ""}
                <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">
                  <button type="button" class="btn btn-ghost btn-sm" data-like-rev="${r.id}">
                    <i data-lucide="thumbs-up" style="${liked ? "color:var(--brand-500);" : ""}"></i>
                    <span>مفيد (${r.likesCount || 0})</span>
                  </button>
                  ${isMine ? `<button type="button" class="btn btn-danger btn-sm" data-del-rev="${r.id}"><i data-lucide="trash-2"></i></button>` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </section>

      <!-- التعليقات المتشعبة المفتوحة مع الشارة القرمزية للمؤلفين -->
      <section class="glass-card section-card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="message-circle"></i><span>النقاش والتعليقات (${comments.length})</span></h2>
        </div>

        <div class="form-group" style="margin-bottom:14px;">
          <textarea id="new-comment-text" class="form-control" placeholder="${Store.user ? "اكتب رأيك أو استفسارك وناقش القراء..." : "سجّل دخولك عشان تشارك برأيك وترد على القراء..."}"></textarea>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-post-comment">
              <i data-lucide="send"></i><span>انشر التعليق</span>
            </button>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${topComments.length === 0 ? `<p class="text-muted" style="text-align:center;">لسّه مفيش تعليقات هنا.</p>` : topComments.map((c) => renderCommentNode(c, repliesMap.get(c.id) || [])).join("")}
        </div>
      </section>
    ` : ""}

    <!-- أعمال ممكن تعجبك -->
    ${similarBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="sparkles"></i><span>${escapeHtml(Store.labels.similarBooksTitle || "أعمال ممكن تعجبك")}</span></h2>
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

  container.querySelector("#btn-go-author")?.addEventListener("click", () => {
    if (book.authorId) navigate(`author/${book.authorId}`);
  });

  container.querySelectorAll("[data-click-tag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigate(`catalog?tag=${encodeURIComponent(btn.getAttribute("data-click-tag"))}`);
    });
  });

  container.querySelector("#btn-book-sub-ad")?.addEventListener("click", () => navigate("subscriptions"));

  container.querySelector("#btn-detail-add-cart")?.addEventListener("click", async () => {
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

  container.querySelector("#btn-stock-alert")?.addEventListener("click", async () => {
    const res = await registerStockAlert(book);
    if (res.requiresLogin) return promptLogin("سجّل دخولك عشان نقدر نبلغك أول ما تتوفر النسخة الورقية.");
    showToast("سجّلنا طلبك! أول ما يتوفر الكتاب هنبلغك على طول.", "success");
  });

  container.querySelector("#btn-detail-open-app")?.addEventListener("click", () => triggerSmartDeepLink(book));

  container.querySelector("#btn-write-review")?.addEventListener("click", () => {
    if (!Store.user) return promptLogin("تقييم الكتب متاح للمسجلين فقط — سجّل دخولك بجوجل في ثانية.");
    openStrictReviewModal(book, myExistingReview, reviews, () => render(container, ctx));
  });

  container.querySelectorAll("[data-like-rev]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!Store.user) return promptLogin("سجّل دخولك عشان تتفاعل مع التقييمات.");
      const rId = btn.getAttribute("data-like-rev");
      const r = reviews.find((x) => x.id === rId);
      const already = (r?.likedBy || []).includes(Store.user.uid);
      await updateDoc(doc(db, "reviews", rId), {
        likedBy: already ? arrayRemove(Store.user.uid) : arrayUnion(Store.user.uid),
        likesCount: increment(already ? -1 : 1)
      });
      render(container, ctx);
    });
  });

  container.querySelectorAll("[data-del-rev]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({ title: "حذف تقييمك", message: "متأكد عايز تمسح تقييمك للكتاب ده؟", danger: true });
      if (!ok) return;
      const rId = btn.getAttribute("data-del-rev");
      await deleteDoc(doc(db, "reviews", rId));
      await recalcBookRating(book, reviews.filter((x) => x.id !== rId));
      showToast("اتمسح تقييمك.", "success");
      render(container, ctx);
    });
  });

  container.querySelector("#btn-post-comment")?.addEventListener("click", async () => {
    if (!Store.user) return promptLogin("سجّل دخولك عشان تشارك في النقاش.");
    const text = container.querySelector("#new-comment-text").value.trim();
    if (!text) return showToast("اكتب تعليقك الأول.", "warning");
    await addDoc(collection(db, "comments"), {
      bookId: book.id,
      parentId: null,
      userId: Store.user.uid,
      userEmail: (Store.user.email || "").toLowerCase(),
      userName: Store.linkedAuthor?.name || Store.user.displayName || "قارئ",
      isVerifiedAuthor: Boolean(Store.linkedAuthor),
      text,
      likesCount: 0,
      likedBy: [],
      repliesCount: 0,
      createdAt: serverTimestamp()
    });
    showToast("اتنشر تعليقك!", "success");
    render(container, ctx);
  });

  container.querySelectorAll("[data-reply-cm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!Store.user) return promptLogin("سجّل دخولك عشان تقدر ترد.");
      const parentId = btn.getAttribute("data-reply-cm");
      openModal({
        title: "اكتب ردك",
        icon: "corner-down-left",
        bodyHtml: `<textarea id="cm-reply-txt" class="form-control" placeholder="رد على التعليق..."></textarea>`,
        footerHtml: `<button type="button" class="btn btn-ghost" id="cm-r-c">إلغاء</button><button type="button" class="btn btn-primary" id="cm-r-s">إرسال الرد</button>`
      });
      document.getElementById("cm-r-c").onclick = closeModal;
      document.getElementById("cm-r-s").onclick = async () => {
        const text = document.getElementById("cm-reply-txt").value.trim();
        if (!text) return showToast("اكتب ردك الأول.", "warning");
        await addDoc(collection(db, "comments"), {
          bookId: book.id,
          parentId,
          userId: Store.user.uid,
          userEmail: (Store.user.email || "").toLowerCase(),
          userName: Store.linkedAuthor?.name || Store.user.displayName || "قارئ",
          isVerifiedAuthor: Boolean(Store.linkedAuthor),
          text,
          likesCount: 0,
          likedBy: [],
          createdAt: serverTimestamp()
        });
        await updateDoc(doc(db, "comments", parentId), { repliesCount: increment(1) }).catch(() => {});
        closeModal();
        showToast("اتضاف ردك!", "success");
        render(container, ctx);
      };
    });
  });

  container.querySelectorAll("[data-like-cm]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!Store.user) return promptLogin("سجّل دخولك عشان تتفاعل.");
      const cId = btn.getAttribute("data-like-cm");
      const c = comments.find((x) => x.id === cId);
      const already = (c?.likedBy || []).includes(Store.user.uid);
      await updateDoc(doc(db, "comments", cId), {
        likedBy: already ? arrayRemove(Store.user.uid) : arrayUnion(Store.user.uid),
        likesCount: increment(already ? -1 : 1)
      });
      render(container, ctx);
    });
  });

  container.querySelectorAll("[data-del-cm]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({ title: "حذف التعليق", message: "تمسح التعليق ده؟", danger: true });
      if (!ok) return;
      await deleteDoc(doc(db, "comments", btn.getAttribute("data-del-cm")));
      showToast("اتمسح التعليق.", "success");
      render(container, ctx);
    });
  });

  refreshIcons(container);

  if (autoOpenApp && canReadDigital) triggerSmartDeepLink(book);
}

function renderCommentNode(c, replies) {
  const liked = Store.user && (c.likedBy || []).includes(Store.user.uid);
  const mine = Store.user && c.userId === Store.user.uid;
  const verified = c.isVerifiedAuthor || isAuthorVerified(c.userEmail);

  return `
    <div style="padding:13px;border-radius:var(--radius-md);background:rgba(255,255,255,0.78);border:1px solid var(--glass-border);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
        <strong style="display:inline-flex;align-items:center;gap:5px;">
          <span>${escapeHtml(c.userName || "قارئ")}</span>
          ${verified ? verifiedBadgeHtml("مؤلف موثّق لدى الدار") : ""}
        </strong>
        <small class="text-muted">${formatDateArabic(c.createdAt)}</small>
      </div>
      <p style="font-size:0.9rem;color:var(--text-secondary);">${escapeHtml(c.text || "")}</p>
      <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">
        <button type="button" class="btn btn-ghost btn-sm" data-like-cm="${c.id}">
          <i data-lucide="thumbs-up" style="${liked ? "color:var(--brand-500);" : ""}"></i>
          <span>${c.likesCount || 0}</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" data-reply-cm="${c.id}">
          <i data-lucide="corner-down-left"></i><span>رد</span>
        </button>
        ${mine ? `<button type="button" class="btn btn-danger btn-sm" data-del-cm="${c.id}"><i data-lucide="trash-2"></i></button>` : ""}
      </div>

      ${replies.length > 0 ? `
        <div style="margin-top:10px;padding-right:14px;border-right:2px solid var(--brand-soft);display:flex;flex-direction:column;gap:8px;">
          ${replies.map((rep) => {
            const repMine = Store.user && rep.userId === Store.user.uid;
            const repVer = rep.isVerifiedAuthor || isAuthorVerified(rep.userEmail);
            return `
              <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-paper);">
                <div style="display:flex;justify-content:space-between;font-size:0.84rem;">
                  <strong style="display:inline-flex;align-items:center;gap:5px;">
                    <span>${escapeHtml(rep.userName || "قارئ")}</span>
                    ${repVer ? verifiedBadgeHtml("مؤلف موثّق لدى الدار") : ""}
                  </strong>
                  <small class="text-muted">${formatDateArabic(rep.createdAt)}</small>
                </div>
                <p style="font-size:0.87rem;color:var(--text-secondary);margin-top:3px;">${escapeHtml(rep.text || "")}</p>
                ${repMine ? `<button type="button" class="btn btn-danger btn-sm" style="margin-top:6px;" data-del-cm="${rep.id}"><i data-lucide="trash-2"></i></button>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

/**
 * تقييم صارم: وثيقة واحدة فقط لكل مستخدم لكل كتاب بمعرّف bookId_uid (منع التكرار وتحديث التقييم عند التعديل)
 */
function openStrictReviewModal(book, existingMine, allReviews, onDone) {
  let stars = existingMine?.rating || 5;

  openModal({
    title: existingMine ? `عدّل تقييمك لـ «${book.title}»` : `قيّم «${book.title}»`,
    icon: "star",
    bodyHtml: `
      <div style="text-align:center;">
        <p class="text-muted" style="margin-bottom:8px;">التقييم متاح مرة واحدة لكل كتاب (وتقدر تعدّله في أي وقت):</p>
        <div style="display:inline-flex;gap:8px;">
          ${[1, 2, 3, 4, 5].map((n) => `
            <button type="button" class="icon-only-btn" data-p-star="${n}" style="color:var(--star-gold);">
              <i data-lucide="star"></i>
            </button>
          `).join("")}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">رأيك في الكتاب (اختياري)</label>
        <textarea id="rev-strict-txt" class="form-control" placeholder="اكتب انطباعك عن القصة والأسلوب...">${escapeHtml(existingMine?.text || "")}</textarea>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-rs-c">إلغاء</button>
      <button type="button" class="btn btn-primary" id="btn-rs-s">${existingMine ? "حفظ التعديل" : "نشر التقييم"}</button>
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
    });
  });

  document.getElementById("btn-rs-c").onclick = closeModal;
  document.getElementById("btn-rs-s").onclick = async () => {
    const reviewId = `${book.id}_${Store.user.uid}`;
    const text = document.getElementById("rev-strict-txt").value.trim();

    await setDoc(doc(db, "reviews", reviewId), {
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
    }, { merge: true });

    const nextList = existingMine
      ? allReviews.map((r) => (r.id === reviewId ? { ...r, rating: stars } : r))
      : [...allReviews, { id: reviewId, rating: stars }];
    await recalcBookRating(book, nextList);

    closeModal();
    showToast(existingMine ? "اتحدّث تقييمك بنجاح!" : "تسلم على تقييمك!", "success");
    onDone();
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

async function shareBookLink(book, url) {
  if (navigator.share) {
    navigator.share({ title: book.title, text: `شوف كتاب «${book.title}» من ${Store.labels.siteName}`, url }).catch(() => {});
  } else {
    await navigator.clipboard?.writeText(url).catch(() => {});
    showToast("اتنسخ رابط الكتاب، تقدر تشاركه دلوقتي!", "success");
  }
}
