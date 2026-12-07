import {
  db,
  collection,
  doc,
  getDocs,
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
  addToCart,
  toggleFavoriteBook,
  recordInterestSignal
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
  updateSeoMeta
} from "../core/ui.js";

/**
 * تشغيل الرابط العميق الذكي: يفتح التطبيق مباشرة إذا كان مثبتاً، وإلا يعرض نافذة التثبيت المرنة
 */
function triggerSmartDeepLink(book) {
  const links = Store.settings.appLinks || {};
  const scheme = (links.deepLinkScheme || "safaqat://").replace(/\/+$/, "");
  const deepUrl = `${scheme}/book/${encodeURIComponent(book.id)}`;

  const showInstallModal = () => {
    const appName = Store.labels.appName || "ص";
    const buttons = [];

    if (links.googlePlayEnabled && links.googlePlayUrl) {
      buttons.push(`
        <a href="${escapeHtml(links.googlePlayUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-block">
          <i data-lucide="smartphone"></i>
          <span>تثبيت من Google Play</span>
        </a>
      `);
    }
    if (links.appGalleryEnabled && links.appGalleryUrl) {
      buttons.push(`
        <a href="${escapeHtml(links.appGalleryUrl)}" target="_blank" rel="noopener" class="btn btn-dark btn-block">
          <i data-lucide="store"></i>
          <span>تثبيت من المتجر البديل</span>
        </a>
      `);
    }
    if (links.directApkEnabled && links.directApkUrl) {
      buttons.push(`
        <a href="${escapeHtml(links.directApkUrl)}" target="_blank" rel="noopener" class="btn btn-ghost btn-block">
          <i data-lucide="download"></i>
          <span>تحميل النسخة المباشرة (APK)</span>
        </a>
      `);
    }

    openModal({
      title: `اقرأ «${book.title}» في تطبيق ${appName}`,
      icon: "smartphone",
      bodyHtml: `
        <p class="text-muted">
          إذا كان تطبيق «${escapeHtml(appName)}» مثبتاً على جهازك يمكنك فتح الكتاب مباشرة، أو تثبيت التطبيق الآن عبر الروابط المعتمدة أدناه:
        </p>
        <a href="${escapeHtml(deepUrl)}" class="btn btn-primary btn-block">
          <i data-lucide="external-link"></i>
          <span>فتح الكتاب داخل التطبيق الآن</span>
        </a>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
          ${buttons.length > 0
            ? buttons.join("")
            : `<div class="badge badge-neutral" style="justify-content:center;padding:12px;">سيتم توفير روابط التحميل فور إطلاق الإصدار القادم.</div>`
          }
        </div>
      `
    });
  };

  // محاولة الفتح التلقائي للتطبيق على الجوال مع سقوط آمن لنافذة التثبيت
  const startedAt = Date.now();
  let blurred = false;
  const onBlur = () => { blurred = true; };
  window.addEventListener("blur", onBlur, { once: true });

  window.location.href = deepUrl;

  setTimeout(() => {
    window.removeEventListener("blur", onBlur);
    if (!blurred && Date.now() - startedAt < 2200) {
      showInstallModal();
    }
  }, 1100);
}

export async function render(container, ctx) {
  const { id, navigate, promptLogin, autoOpenApp } = ctx;
  const book = Store.books.find((b) => b.id === id);

  if (!book) {
    container.innerHTML = `
      <div class="glass-card empty-state">
        <i data-lucide="book-x"></i>
        <p>عذراً، لم يتم العثور على هذا الكتاب.</p>
        <button type="button" class="btn btn-primary" style="margin-top:12px;" data-back-catalog>العودة للمكتبة</button>
      </div>
    `;
    container.querySelector("[data-back-catalog]")?.addEventListener("click", () => navigate("catalog"));
    refreshIcons(container);
    return;
  }

  recordInterestSignal(book);
  if (Store.user) {
    updateDoc(doc(db, "books", book.id), { viewsCount: increment(1) }).catch(() => {});
  }

  updateSeoMeta({
    title: `${book.title} — ${book.authorName || ""} | ${Store.labels.siteName}`,
    description: (book.description || `كتاب ${book.title} متوفر ورقياً ورقمياً لدى ${Store.labels.siteName}`).slice(0, 155),
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Book",
      name: book.title,
      author: { "@type": "Person", name: book.authorName || "" },
      isbn: book.isbn || undefined,
      numberOfPages: book.pagesCount || undefined,
      image: book.coverUrl || undefined,
      description: book.description || undefined
    }
  });

  // جلب التقييمات والتعليقات لهذا الكتاب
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

  const currency = Store.settings.currency || "ر.س";
  const vis = Store.settings.visibility || {};
  const appName = Store.labels.appName || "ص";
  const isFav = Store.favorites.has(book.id);

  const canBuyPaper =
    vis.paperBooks !== false &&
    (book.availability === "both" || book.availability === "paper_only" || !book.availability) &&
    Number(book.paperStock ?? 1) > 0;

  const canReadDigital =
    vis.ebooks !== false &&
    book.availability !== "paper_only";

  const hasDiscount = book.oldPaperPrice && Number(book.oldPaperPrice) > Number(book.paperPrice || 0);
  const similarBooks = getSimilarBooks(book, 6);

  // حساب توزيع النجوم بأسلوب جوجل
  const totalReviews = reviews.length;
  const avgRating = totalReviews > 0
    ? reviews.reduce((s, r) => s + Number(r.rating || 5), 0) / totalReviews
    : Number(book.ratingAvg || 0);
  const starBuckets = [5, 4, 3, 2, 1].map((star) => {
    const cnt = reviews.filter((r) => Math.round(Number(r.rating || 5)) === star).length;
    const pct = totalReviews > 0 ? Math.round((cnt / totalReviews) * 100) : 0;
    return { star, cnt, pct };
  });

  // تنظيم التعليقات المتشعبة (رئيسية + ردود فرعية)
  const topComments = comments.filter((c) => !c.parentId);
  const repliesByParent = new Map();
  comments.filter((c) => c.parentId).forEach((rep) => {
    if (!repliesByParent.has(rep.parentId)) repliesByParent.set(rep.parentId, []);
    repliesByParent.get(rep.parentId).push(rep);
  });

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
      <button type="button" class="icon-only-btn" id="btn-book-back" aria-label="رجوع">
        <i data-lucide="arrow-right"></i>
      </button>
      <div style="display:flex;gap:8px;">
        <button type="button" class="icon-only-btn ${isFav ? "active" : ""}" id="btn-book-fav" aria-label="المفضلة">
          <i data-lucide="heart"></i>
        </button>
        <button type="button" class="icon-only-btn" id="btn-book-share" aria-label="مشاركة الرابط الذكي">
          <i data-lucide="share-2"></i>
        </button>
      </div>
    </div>

    <!-- البطاقة الرئيسية للكتاب: الغلاف في الزاوية اليمنى وبجانبه وتحته كافة التفاصيل -->
    <section class="glass-card section-card">
      <div class="book-detail-hero">
        <div>
          ${book.coverUrl
            ? `<img class="book-detail-cover" src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" />`
            : `<div class="book-detail-cover book-cover-placeholder"><i data-lucide="book-open"></i></div>`
          }
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <span class="badge badge-brand">${escapeHtml(book.category || "عام")}</span>
            ${book.isKids ? `<span class="badge badge-info">مناسب للأطفال</span>` : ""}
            ${book.isFree ? `<span class="badge badge-success">مجاني في تطبيق ${escapeHtml(appName)}</span>` : ""}
            ${book.availability === "paper_out_of_stock"
              ? `<span class="badge badge-warning">نفدت الكمية الورقية — متاح رقمياً الآن</span>`
              : ""
            }
          </div>

          <h1 style="font-size:1.75rem;line-height:1.3;">${escapeHtml(book.title)}</h1>

          <div>
            <button type="button" class="link-btn" id="btn-go-author" style="font-size:1rem;color:var(--brand-600);">
              <i data-lucide="feather" style="width:16px;height:16px;vertical-align:middle;"></i>
              <span>${escapeHtml(book.authorName || "مؤلف الدار")}</span>
            </button>
          </div>

          <div class="stars-row">
            ${[1, 2, 3, 4, 5].map((n) => `
              <i data-lucide="star" style="${n <= Math.round(avgRating) ? "fill:var(--star-gold);" : "opacity:0.3;"}"></i>
            `).join("")}
            <strong style="color:var(--ink-900);margin-right:4px;">${avgRating.toFixed(1)}</strong>
            <span class="text-muted" style="font-size:0.84rem;">(${totalReviews} تقييم)</span>
          </div>

          ${canBuyPaper ? `
            <div style="margin:6px 0;">
              <span style="font-size:1.6rem;font-weight:800;color:var(--brand-600);">
                ${formatCurrency(book.paperPrice || 0, currency)}
              </span>
              ${hasDiscount
                ? `<span class="price-old" style="font-size:1rem;">${formatCurrency(book.oldPaperPrice, currency)}</span>`
                : ""
              }
            </div>
          ` : ""}

          <!-- أزرار الشراء الورقي والقراءة في تطبيق ص -->
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">
            ${canBuyPaper ? `
              <button type="button" class="btn btn-primary btn-lg" id="btn-detail-add-cart">
                <i data-lucide="shopping-bag"></i>
                <span>${escapeHtml(Store.labels.buyPaperBtn || "أضف النسخة الورقية للسلة")}</span>
              </button>
            ` : ""}

            ${canReadDigital ? `
              <button type="button" class="btn ${canBuyPaper ? "btn-dark" : "btn-primary"} btn-lg" id="btn-detail-open-app">
                <i data-lucide="smartphone"></i>
                <span>${escapeHtml(Store.labels.readInAppBtn || `اقرأ النسخة الإلكترونية في تطبيق ${appName}`)}</span>
              </button>
            ` : ""}
          </div>

          <!-- بطاقات المواصفات -->
          <div class="book-specs-grid">
            ${book.pagesCount ? `<div class="spec-pill"><small>عدد الصفحات</small><strong>${book.pagesCount} صفحة</strong></div>` : ""}
            ${book.publishYear ? `<div class="spec-pill"><small>سنة الإصدار</small><strong>${book.publishYear}</strong></div>` : ""}
            ${book.isbn ? `<div class="spec-pill"><small>ISBN</small><strong class="ltr-text">${escapeHtml(book.isbn)}</strong></div>` : ""}
            <div class="spec-pill">
              <small>التوفر</small>
              <strong>${canBuyPaper ? "ورقي متوفر" : "نسخة رقمية"}</strong>
            </div>
          </div>
        </div>
      </div>

      <!-- نبذة الكتاب والوسوم -->
      <div style="margin-top:22px;padding-top:18px;border-top:1px solid var(--glass-border);">
        <h2 class="section-title" style="margin-bottom:10px;">
          <i data-lucide="align-right"></i>
          <span>عن هذا العمل</span>
        </h2>
        <p style="white-space:pre-line;color:var(--text-secondary);line-height:1.85;">
          ${escapeHtml(book.description || "لا توجد نبذة مضافة لهذا العمل بعد.")}
        </p>

        ${(book.tags || []).length > 0 ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:14px;">
            ${book.tags.map((t) => `<span class="badge badge-neutral"># ${escapeHtml(t)}</span>`).join("")}
          </div>
        ` : ""}
      </div>
    </section>

    <!-- التقييمات والتعليقات المتشعبة (أسلوب جوجل - للمسجلين فقط) -->
    ${vis.reviews !== false ? `
      <section class="glass-card section-card">
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="star"></i>
            <span>التقييمات وآراء القراء</span>
          </h2>
          <button type="button" class="btn btn-primary btn-sm" id="btn-write-review">
            <i data-lucide="pen-line"></i>
            <span>أضف تقييمك</span>
          </button>
        </div>

        <div class="rating-summary-box">
          <div class="rating-big-score">
            <strong>${avgRating.toFixed(1)}</strong>
            <div class="stars-row" style="justify-content:center;margin:4px 0;">
              ${[1, 2, 3, 4, 5].map((n) => `
                <i data-lucide="star" style="${n <= Math.round(avgRating) ? "fill:var(--star-gold);" : "opacity:0.3;"}"></i>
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

        <div style="display:flex;flex-direction:column;gap:12px;margin-top:16px;">
          ${reviews.length === 0 ? `
            <p class="text-muted" style="text-align:center;padding:12px;">كن أول من يقيّم هذا الكتاب.</p>
          ` : reviews.map((r) => {
            const liked = Store.user && (r.likedBy || []).includes(Store.user.uid);
            const isMine = Store.user && r.userId === Store.user.uid;
            return `
              <div style="padding:14px;border-radius:var(--radius-md);background:rgba(255,255,255,0.74);border:1px solid var(--glass-border);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                  <div>
                    <strong>${escapeHtml(r.userName || "قارئ")}</strong>
                    <div class="stars-row" style="margin-top:2px;">
                      ${[1, 2, 3, 4, 5].map((n) => `
                        <i data-lucide="star" style="width:13px;height:13px;${n <= Number(r.rating || 5) ? "fill:var(--star-gold);" : "opacity:0.25;"}"></i>
                      `).join("")}
                    </div>
                  </div>
                  <small class="text-muted">${formatDateArabic(r.createdAt)}</small>
                </div>
                <p style="font-size:0.92rem;color:var(--text-secondary);">${escapeHtml(r.text || "")}</p>
                <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">
                  <button type="button" class="btn btn-ghost btn-sm" data-like-review="${r.id}">
                    <i data-lucide="thumbs-up" style="${liked ? "color:var(--brand-500);" : ""}"></i>
                    <span>مفيد (${r.likesCount || 0})</span>
                  </button>
                  ${isMine ? `
                    <button type="button" class="btn btn-danger btn-sm" data-del-review="${r.id}">
                      <i data-lucide="trash-2"></i>
                    </button>
                  ` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </section>

      <!-- النقاشات والتعليقات المتشعبة -->
      <section class="glass-card section-card">
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="message-circle"></i>
            <span>النقاش والتعليقات (${comments.length})</span>
          </h2>
        </div>

        <div class="form-group" style="margin-bottom:16px;">
          <textarea id="new-comment-text" class="form-control" placeholder="${Store.user ? "شارك القراء رأيك أو استفسارك حول الكتاب..." : "سجّل دخولك لتتمكن من إضافة تعليق أو رد..."}"></textarea>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-post-comment">
              <i data-lucide="send"></i>
              <span>نشر التعليق</span>
            </button>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px;">
          ${topComments.length === 0 ? `
            <p class="text-muted" style="text-align:center;">لا توجد تعليقات بعد.</p>
          ` : topComments.map((c) => renderCommentThread(c, repliesByParent.get(c.id) || [])).join("")}
        </div>
      </section>
    ` : ""}

    <!-- خوارزمية أعمال قد تهمك -->
    ${similarBooks.length > 0 ? `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="sparkles"></i>
            <span>${escapeHtml(Store.labels.similarBooksTitle || "أعمال قد تهمك")}</span>
          </h2>
        </div>
        <div class="books-grid">
          ${similarBooks.map(buildBookCardHtml).join("")}
        </div>
      </section>
    ` : ""}
  `;

  // ربط الأزرار
  container.querySelector("#btn-book-back")?.addEventListener("click", () => navigate("catalog"));

  container.querySelector("#btn-go-author")?.addEventListener("click", () => {
    if (book.authorId) navigate(`author/${book.authorId}`);
  });

  container.querySelector("#btn-book-fav")?.addEventListener("click", async (e) => {
    const res = await toggleFavoriteBook(book.id);
    if (res.requiresLogin) return promptLogin("سجّل دخولك لحفظ الكتاب في المفضلة.");
    e.currentTarget.classList.toggle("active", res.added);
    showToast(res.added ? "أُضيف إلى المفضلة." : "أُزيل من المفضلة.", "info");
  });

  container.querySelector("#btn-book-share")?.addEventListener("click", async () => {
    const base = Store.settings.appLinks?.webBaseUrl || window.location.origin + window.location.pathname;
    const shareUrl = `${base.replace(/\/+$/, "")}/#/book/${encodeURIComponent(book.id)}?openApp=1`;
    if (navigator.share) {
      navigator.share({ title: book.title, text: `كتاب «${book.title}» من ${Store.labels.siteName}`, url: shareUrl }).catch(() => {});
    } else {
      await navigator.clipboard?.writeText(shareUrl).catch(() => {});
      showToast("تم نسخ الرابط الذكي للكتاب، يمكنك مشاركته الآن عبر واتساب.", "success");
    }
  });

  container.querySelector("#btn-detail-add-cart")?.addEventListener("click", async () => {
    await addToCart({
      id: book.id,
      type: "book",
      title: book.title,
      unitPrice: book.paperPrice || 0,
      image: book.coverUrl || "",
      qty: 1
    });
    showToast(`تمت إضافة «${book.title}» إلى سلتك.`, "success");
  });

  container.querySelector("#btn-detail-open-app")?.addEventListener("click", () => {
    triggerSmartDeepLink(book);
  });

  // نافذة إضافة تقييم
  container.querySelector("#btn-write-review")?.addEventListener("click", () => {
    if (!Store.user) return promptLogin("تقييم الكتب متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك الآن.");
    openReviewModal(book, reviews, () => render(container, ctx));
  });

  // إعجاب أو حذف تقييم
  container.querySelectorAll("[data-like-review]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!Store.user) return promptLogin("سجّل دخولك للتفاعل مع التقييمات.");
      const rId = btn.getAttribute("data-like-review");
      const r = reviews.find((x) => x.id === rId);
      const already = (r?.likedBy || []).includes(Store.user.uid);
      await updateDoc(doc(db, "reviews", rId), {
        likedBy: already ? arrayRemove(Store.user.uid) : arrayUnion(Store.user.uid),
        likesCount: increment(already ? -1 : 1)
      });
      render(container, ctx);
    });
  });

  container.querySelectorAll("[data-del-review]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({ title: "حذف تقييمك", message: "هل تريد حذف تقييمك لهذا الكتاب؟", danger: true });
      if (!ok) return;
      const rId = btn.getAttribute("data-del-review");
      const r = reviews.find((x) => x.id === rId);
      await deleteDoc(doc(db, "reviews", rId));
      await recalcBookRating(book, reviews.filter((x) => x.id !== rId));
      showToast("تم حذف تقييمك.", "success");
      render(container, ctx);
    });
  });

  // نشر تعليق رئيسي
  container.querySelector("#btn-post-comment")?.addEventListener("click", async () => {
    if (!Store.user) return promptLogin("التعليق متاح للمستخدمين المسجلين فقط. سجّل دخولك الآن.");
    const text = container.querySelector("#new-comment-text").value.trim();
    if (!text) return showToast("اكتب نص التعليق أولاً.", "warning");
    await addDoc(collection(db, "comments"), {
      bookId: book.id,
      parentId: null,
      userId: Store.user.uid,
      userName: Store.user.displayName || "قارئ",
      text,
      likesCount: 0,
      likedBy: [],
      repliesCount: 0,
      createdAt: serverTimestamp()
    });
    showToast("تم نشر تعليقك.", "success");
    render(container, ctx);
  });

  // ردود وإعجابات وحذف التعليقات
  container.querySelectorAll("[data-reply-comment]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!Store.user) return promptLogin("سجّل دخولك للرد على التعليقات.");
      const parentId = btn.getAttribute("data-reply-comment");
      openModal({
        title: "إضافة رد على التعليق",
        icon: "corner-down-left",
        bodyHtml: `<textarea id="reply-box-txt" class="form-control" placeholder="اكتب ردك هنا..."></textarea>`,
        footerHtml: `
          <button type="button" class="btn btn-ghost" id="btn-rep-cancel">إلغاء</button>
          <button type="button" class="btn btn-primary" id="btn-rep-send">إرسال الرد</button>
        `
      });
      document.getElementById("btn-rep-cancel").onclick = closeModal;
      document.getElementById("btn-rep-send").onclick = async () => {
        const txt = document.getElementById("reply-box-txt").value.trim();
        if (!txt) return showToast("اكتب نص الرد.", "warning");
        await addDoc(collection(db, "comments"), {
          bookId: book.id,
          parentId,
          userId: Store.user.uid,
          userName: Store.user.displayName || "قارئ",
          text: txt,
          likesCount: 0,
          likedBy: [],
          createdAt: serverTimestamp()
        });
        await updateDoc(doc(db, "comments", parentId), { repliesCount: increment(1) }).catch(() => {});
        closeModal();
        showToast("تمت إضافة الرد.", "success");
        render(container, ctx);
      };
    });
  });

  container.querySelectorAll("[data-like-comment]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!Store.user) return promptLogin("سجّل دخولك للتفاعل مع التعليقات.");
      const cId = btn.getAttribute("data-like-comment");
      const c = comments.find((x) => x.id === cId);
      const already = (c?.likedBy || []).includes(Store.user.uid);
      await updateDoc(doc(db, "comments", cId), {
        likedBy: already ? arrayRemove(Store.user.uid) : arrayUnion(Store.user.uid),
        likesCount: increment(already ? -1 : 1)
      });
      render(container, ctx);
    });
  });

  container.querySelectorAll("[data-del-comment]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({ title: "حذف التعليق", message: "هل تريد حذف هذا التعليق؟", danger: true });
      if (!ok) return;
      await deleteDoc(doc(db, "comments", btn.getAttribute("data-del-comment")));
      showToast("تم حذف التعليق.", "success");
      render(container, ctx);
    });
  });

  bindBookCardEvents(container, ctx);
  refreshIcons(container);

  // عند فتح رابط مشارك من تطبيق ص، يحاول فتح التطبيق تلقائياً إن كان مثبتاً
  if (autoOpenApp && canReadDigital) {
    triggerSmartDeepLink(book);
  }
}

function renderCommentThread(comment, replies) {
  const liked = Store.user && (comment.likedBy || []).includes(Store.user.uid);
  const isMine = Store.user && comment.userId === Store.user.uid;

  return `
    <div style="padding:14px;border-radius:var(--radius-md);background:rgba(255,255,255,0.76);border:1px solid var(--glass-border);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
        <strong>${escapeHtml(comment.userName || "قارئ")}</strong>
        <small class="text-muted">${formatDateArabic(comment.createdAt)}</small>
      </div>
      <p style="font-size:0.92rem;color:var(--text-secondary);">${escapeHtml(comment.text || "")}</p>
      <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">
        <button type="button" class="btn btn-ghost btn-sm" data-like-comment="${comment.id}">
          <i data-lucide="thumbs-up" style="${liked ? "color:var(--brand-500);" : ""}"></i>
          <span>${comment.likesCount || 0}</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" data-reply-comment="${comment.id}">
          <i data-lucide="corner-down-left"></i>
          <span>رد</span>
        </button>
        ${isMine ? `
          <button type="button" class="btn btn-danger btn-sm" data-del-comment="${comment.id}">
            <i data-lucide="trash-2"></i>
          </button>
        ` : ""}
      </div>

      ${replies.length > 0 ? `
        <div style="margin-top:10px;padding-right:16px;border-right:2px solid var(--brand-soft);display:flex;flex-direction:column;gap:8px;">
          ${replies.map((rep) => {
            const repMine = Store.user && rep.userId === Store.user.uid;
            return `
              <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-paper);">
                <div style="display:flex;justify-content:space-between;font-size:0.84rem;">
                  <strong>${escapeHtml(rep.userName || "قارئ")}</strong>
                  <small class="text-muted">${formatDateArabic(rep.createdAt)}</small>
                </div>
                <p style="font-size:0.88rem;color:var(--text-secondary);margin-top:3px;">${escapeHtml(rep.text || "")}</p>
                ${repMine ? `
                  <button type="button" class="btn btn-danger btn-sm" style="margin-top:6px;" data-del-comment="${rep.id}">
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

function openReviewModal(book, existingReviews, onDone) {
  let chosenStars = 5;

  openModal({
    title: `تقييم «${book.title}»`,
    icon: "star",
    bodyHtml: `
      <div style="text-align:center;">
        <p class="text-muted" style="margin-bottom:10px;">اختر عدد النجوم:</p>
        <div id="star-picker" style="display:inline-flex;gap:8px;">
          ${[1, 2, 3, 4, 5].map((n) => `
            <button type="button" class="icon-only-btn" data-pick-star="${n}" style="color:var(--star-gold);">
              <i data-lucide="star" style="fill:var(--star-gold);"></i>
            </button>
          `).join("")}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">رأيك حول الكتاب (اختياري)</label>
        <textarea id="rev-input-text" class="form-control" placeholder="اكتب انطباعك عن الأسلوب، الحبكة، والطباعة..."></textarea>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-rev-cancel">إلغاء</button>
      <button type="button" class="btn btn-primary" id="btn-rev-submit">نشر التقييم</button>
    `
  });

  const paintStars = () => {
    document.querySelectorAll("[data-pick-star]").forEach((btn) => {
      const n = Number(btn.getAttribute("data-pick-star"));
      const svg = btn.querySelector("svg, i");
      if (svg) svg.style.fill = n <= chosenStars ? "var(--star-gold)" : "none";
      btn.style.opacity = n <= chosenStars ? "1" : "0.45";
    });
  };
  paintStars();

  document.querySelectorAll("[data-pick-star]").forEach((btn) => {
    btn.addEventListener("click", () => {
      chosenStars = Number(btn.getAttribute("data-pick-star"));
      paintStars();
    });
  });

  document.getElementById("btn-rev-cancel").onclick = closeModal;
  document.getElementById("btn-rev-submit").onclick = async () => {
    const text = document.getElementById("rev-input-text").value.trim();
    const newRev = {
      bookId: book.id,
      bookTitle: book.title,
      userId: Store.user.uid,
      userName: Store.user.displayName || "قارئ",
      rating: chosenStars,
      text,
      likesCount: 0,
      likedBy: [],
      createdAt: serverTimestamp()
    };
    await addDoc(collection(db, "reviews"), newRev);
    await recalcBookRating(book, [...existingReviews, { rating: chosenStars }]);
    closeModal();
    showToast("شكراً لتقييمك!", "success");
    onDone();
  };
}

async function recalcBookRating(book, reviewsList) {
  const count = reviewsList.length;
  const sum = reviewsList.reduce((acc, r) => acc + Number(r.rating || 5), 0);
  const avg = count > 0 ? Number((sum / count).toFixed(2)) : 0;
  book.ratingCount = count;
  book.ratingSum = sum;
  book.ratingAvg = avg;
  await updateDoc(doc(db, "books", book.id), {
    ratingCount: count,
    ratingSum: sum,
    ratingAvg: avg
  }).catch(() => {});
}
