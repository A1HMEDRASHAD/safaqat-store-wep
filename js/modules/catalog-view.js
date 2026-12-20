import {
  Store,
  addToCart,
  setBooksViewMode,
  loadMoreBooks,
  ensureAccessories,
  feature
} from "../core/store.js";
import {
  buildBookCardHtml,
  bindBookCardEvents,
  buildViewModeSwitcherHtml,
  buildSubscriptionShowcaseHtml
} from "./home-view.js";
import { buildBookBundleHtml, bindBookBundleEvents } from "./book-bundles.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  showToast,
  formatCurrency,
  updateSeoMeta,
  runButtonAction
} from "../core/ui.js";

let catState = {
  tab: "books", // books | accessories
  categoryId: "all",
  branchId: "all",
  tagFilter: "",
  format: "all", // all | paper | ebook
  sort: "newest" // newest | rating | price_asc
};

let activeLoadObserver = null;

function disconnectObserver() {
  if (activeLoadObserver) {
    activeLoadObserver.disconnect();
    activeLoadObserver = null;
  }
}

function filterAndSortBooks(booksSource, activeCatObj) {
  let list = [...booksSource];

  if (catState.categoryId !== "all") {
    list = list.filter(
      (b) => b.categoryId === catState.categoryId || b.category === activeCatObj?.name
    );
  }
  if (catState.branchId !== "all") {
    list = list.filter((b) => b.branchId === catState.branchId);
  }
  if (catState.tagFilter) {
    const lowTag = catState.tagFilter.toLowerCase();
    list = list.filter((b) => (b.tags || []).some((t) => t.toLowerCase() === lowTag));
  }
  if (catState.format === "paper") {
    list = list.filter((b) => b.availability !== "ebook_only");
  } else if (catState.format === "ebook") {
    list = list.filter((b) => b.availability !== "paper_only");
  }

  if (catState.sort === "rating") {
    list.sort((a, b) => Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0));
  } else if (catState.sort === "price_asc") {
    list.sort((a, b) => Number(a.paperPrice || 0) - Number(b.paperPrice || 0));
  }

  return list;
}

export async function render(container, ctx) {
  disconnectObserver();


  // مزامنة الحالة مع الرابط عند التنقل الخارجي لمنع التصاق الفلاتر السابقة
  if (!ctx.internal) {
    if (ctx.hasUrlFilters) {
      catState.tab = ctx.tab || "books";
      catState.categoryId = ctx.cat || "all";
      catState.branchId = ctx.branch || "all";
      catState.tagFilter = ctx.tag || "";
    } else {
      catState.tab = "books";
      catState.categoryId = "all";
      catState.branchId = "all";
      catState.tagFilter = "";
      catState.format = "all";
      catState.sort = "newest";
    }
  }

  if (!feature("store.section.accessories") && catState.tab === "accessories") {
    catState.tab = "books";
  }

  if (catState.tab === "accessories" && !Store.accessoriesLoaded) {
    container.innerHTML = `
      <div class="boot-skeleton" aria-hidden="true">
        <div class="skeleton-pills">
          <div class="skeleton-block skeleton-pill"></div>
          <div class="skeleton-block skeleton-pill"></div>
        </div>
        <div class="skeleton-grid">
          <div class="skeleton-block skeleton-card"></div>
          <div class="skeleton-block skeleton-card"></div>
          <div class="skeleton-block skeleton-card"></div>
        </div>
      </div>
    `;
    await ensureAccessories();
    if (ctx.isStale?.()) return;
  }

  const activeCatObj = Store.categories.find((c) => c.id === catState.categoryId);
  const branches = (activeCatObj?.branches || []).filter((b) => b.visible !== false);

  updateSeoMeta({
    title: `${catState.tagFilter ? `#${catState.tagFilter}` : activeCatObj ? activeCatObj.name : Store.labels.booksSection} | ${Store.labels.siteName}`,
    description: `تصفح إصدارات ${Store.labels.siteName} بكل سهولة.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon.svg"
  });

  const books = filterAndSortBooks(Store.books, activeCatObj);
  const modeClass =
    Store.viewMode === "shelf" ? "shelf-mode" : Store.viewMode === "list" ? "list-mode" : "";
  const currency = Store.settings.currency || "ج.م";
  const appName = Store.labels.appName || "SAAD";

  const hasActiveFilters =
    catState.categoryId !== "all" ||
    catState.branchId !== "all" ||
    Boolean(catState.tagFilter) ||
    catState.format !== "all" ||
    catState.sort !== "newest";

  const rerenderInternal = () => render(container, { ...ctx, internal: true });

  container.innerHTML = `
    <!-- شريط علوي مضغوط: تبويبات الكتب/الإكسسوارات + محوّل العرض -->
    <div class="section-header" style="margin-bottom:0;">
      <div class="pills-strip" role="tablist">
        <button type="button" class="pill-btn ${catState.tab === "books" ? "active" : ""}" data-c-tab="books" role="tab">
          <i data-lucide="book-open"></i>
          <span>${escapeHtml(Store.labels.booksSection)}</span>
          <span class="badge ${catState.tab === "books" ? "badge-solid" : "badge-neutral"}" style="padding:1px 7px;font-size:0.7rem;">${books.length}</span>
        </button>
        ${feature("store.section.accessories") ? `
          <button type="button" class="pill-btn ${catState.tab === "accessories" ? "active" : ""}" data-c-tab="accessories" role="tab">
            <i data-lucide="sparkles"></i>
            <span>${escapeHtml(Store.labels.accessoriesSection)}</span>
          </button>
        ` : ""}
      </div>

      ${catState.tab === "books" ? buildViewModeSwitcherHtml() : ""}
    </div>

    ${catState.tab === "books" ? `
      <!-- أشرطة التصفية الأفقية المنظمة بالأيقونات -->
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${Store.categories.length > 0 ? `
          <div class="pills-strip" aria-label="أقسام المكتبة">
            <button type="button" class="pill-btn ${catState.categoryId === "all" ? "active" : ""}" data-pick-cat="all">
              <i data-lucide="layers"></i>
              <span>الكل</span>
            </button>
            ${Store.categories.map((c) => `
              <button type="button" class="pill-btn ${catState.categoryId === c.id ? "active" : ""}" data-pick-cat="${escapeHtml(c.id)}">
                <i data-lucide="bookmark"></i>
                <span>${escapeHtml(c.name)}</span>
              </button>
            `).join("")}
          </div>
        ` : ""}

        ${branches.length > 0 ? `
          <div class="pills-strip" aria-label="الأقسام الفرعية">
            <button type="button" class="pill-btn ${catState.branchId === "all" ? "active" : ""}" data-pick-br="all">
              <i data-lucide="git-branch"></i>
              <span>كل الفروع</span>
            </button>
            ${branches.map((br) => `
              <button type="button" class="pill-btn ${catState.branchId === br.id ? "active" : ""}" data-pick-br="${escapeHtml(br.id)}">
                <i data-lucide="tag"></i>
                <span>${escapeHtml(br.name)}</span>
              </button>
            `).join("")}
          </div>
        ` : ""}

        <!-- شريط الصيغة والترتيب -->
        <div class="pills-strip" aria-label="تصفية وترتيب">
          <button type="button" class="pill-btn ${catState.format === "all" ? "active" : ""}" data-pick-fmt="all">
            <i data-lucide="library"></i>
            <span>ورقي ورقمي</span>
          </button>
          ${feature("store.section.paperBooks") ? `
            <button type="button" class="pill-btn ${catState.format === "paper" ? "active" : ""}" data-pick-fmt="paper">
              <i data-lucide="book-marked"></i>
              <span>ورقي</span>
            </button>
          ` : ""}
          ${feature("store.section.ebooks") ? `
            <button type="button" class="pill-btn ${catState.format === "ebook" ? "active" : ""}" data-pick-fmt="ebook">
              <i data-lucide="smartphone"></i>
              <span>تطبيق ${escapeHtml(appName)}</span>
            </button>
          ` : ""}
          <button type="button" class="pill-btn ${catState.sort === "newest" ? "active" : ""}" data-pick-sort="newest">
            <i data-lucide="clock"></i>
            <span>الأحدث</span>
          </button>
          <button type="button" class="pill-btn ${catState.sort === "rating" ? "active" : ""}" data-pick-sort="rating">
            <i data-lucide="star"></i>
            <span>الأعلى تقييماً</span>
          </button>
          <button type="button" class="pill-btn ${catState.sort === "price_asc" ? "active" : ""}" data-pick-sort="price_asc">
            <i data-lucide="arrow-down-narrow-wide"></i>
            <span>الأقل سعراً</span>
          </button>
        </div>

        ${hasActiveFilters ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 2px;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${catState.tagFilter ? `
                <span class="badge badge-brand">
                  <i data-lucide="hash"></i>
                  <span>${escapeHtml(catState.tagFilter)}</span>
                </span>
              ` : ""}
              <span class="text-muted" style="font-size:0.82rem;display:inline-flex;align-items:center;gap:5px;">
                <i data-lucide="filter" style="width:14px;height:14px;color:var(--brand-500);"></i>
                <span>النتائج المعروضة: <strong id="catalog-count-num" class="tabular-nums">${books.length}</strong></span>
              </span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-reset-catalog-filters">
              <i data-lucide="rotate-ccw"></i>
              <span>إعادة ضبط الفلاتر</span>
            </button>
          </div>
        ` : ""}
      </div>

      ${books.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="book-x"></i>
          <p>مفيش كتب مطابقة للاختيار ده حالياً.</p>
          ${hasActiveFilters ? `
            <button type="button" class="btn btn-primary btn-sm" style="margin-top:12px;" id="btn-empty-reset-filters">
              <i data-lucide="rotate-ccw"></i>
              <span>عرض جميع الكتب</span>
            </button>
          ` : ""}
        </div>
      ` : `
        ${buildBookBundleHtml({ pageKey: "catalog", slot: 0, books, categoryName: activeCatObj?.name || "" })}
        <div id="catalog-books-grid" class="books-grid ${modeClass}">
          ${books.map(buildBookCardHtml).join("")}
        </div>
      `}

      ${buildBookBundleHtml({ pageKey: "catalog", slot: 1, books, categoryName: activeCatObj?.name || "" })}

      ${Store.hasMoreBooks ? `
        <div id="catalog-load-more-sentinel" style="text-align:center;padding:8px 0;">
          <button type="button" id="btn-catalog-more" class="btn btn-ghost">
            <i data-lucide="chevrons-down" class="icon-float"></i>
            <span>تحميل المزيد من الكتب</span>
          </button>
        </div>
      ` : ""}

      <!-- عرض باقات الاشتراك بأسلوب أنيق أسفل المكتبة لتسهيل الوصول إليها -->
      ${buildSubscriptionShowcaseHtml({
        eyebrow: `تقرأ كثيراً؟ وفّر مع تطبيق «${appName}»`,
        headline: `افتح مكتبة «${escapeHtml(Store.labels.siteName)}» الرقمية باشتراك واحد`,
        ctaLabel: "استعرض باقات الاشتراك"
      })}
    ` : `
      ${Store.accessories.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="sparkles"></i>
          <p>لا توجد إكسسوارات متوفرة حالياً.</p>
        </div>
      ` : `
        <div class="cards-grid">
          ${Store.accessories.map((item) => `
            <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
              ${item.imageUrl
                ? `<img src="${escapeHtml(safeUrl(item.imageUrl))}" style="width:100%;height:190px;object-fit:cover;border-radius:var(--r-media, 6px);" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" />`
                : `<div style="height:155px;border-radius:14px;background:var(--bg-paper-alt);display:flex;align-items:center;justify-content:center;color:var(--brand-500);"><i data-lucide="sparkles" style="width:32px;height:32px;"></i></div>`
              }
              <h3 style="display:flex;align-items:center;gap:6px;font-size:1.02rem;">
                <i data-lucide="gift" style="width:16px;height:16px;color:var(--brand-500);flex-shrink:0;"></i>
                <span>${escapeHtml(item.title)}</span>
              </h3>
              ${item.description ? `<p class="text-muted" style="font-size:0.85rem;line-height:1.65;">${escapeHtml(item.description)}</p>` : ""}
              <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px solid var(--glass-border);">
                <span class="price-tag" style="font-size:1.05rem;">${formatCurrency(item.price || 0, currency)}</span>
                <button type="button" class="btn btn-primary btn-sm" data-add-acc="${escapeHtml(item.id)}">
                  <i data-lucide="shopping-bag"></i>
                  <span>أضف للسلة</span>
                </button>
              </div>
            </article>
          `).join("")}
        </div>
      `}
    `}
  `;

  // ربط أحداث التبويبات والفلاتر
  container.querySelectorAll("[data-c-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.tab = btn.getAttribute("data-c-tab");
      rerenderInternal();
    });
  });

  container.querySelectorAll("[data-set-vmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setBooksViewMode(btn.getAttribute("data-set-vmode"));
      rerenderInternal();
    });
  });

  container.querySelectorAll("[data-pick-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.categoryId = btn.getAttribute("data-pick-cat");
      catState.branchId = "all";
      rerenderInternal();
    });
  });

  container.querySelectorAll("[data-pick-br]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.branchId = btn.getAttribute("data-pick-br");
      rerenderInternal();
    });
  });

  container.querySelectorAll("[data-pick-fmt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.format = btn.getAttribute("data-pick-fmt");
      rerenderInternal();
    });
  });

  container.querySelectorAll("[data-pick-sort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.sort = btn.getAttribute("data-pick-sort");
      rerenderInternal();
    });
  });

  const resetAllFilters = () => {
    catState.categoryId = "all";
    catState.branchId = "all";
    catState.tagFilter = "";
    catState.format = "all";
    catState.sort = "newest";
    rerenderInternal();
  };

  container.querySelector("#btn-reset-catalog-filters")?.addEventListener("click", resetAllFilters);
  container.querySelector("#btn-empty-reset-filters")?.addEventListener("click", resetAllFilters);

  // تحميل تدريجي سلس بإلحاق البطاقات الجديدة بدون إعادة رسم كاملة أو قفزة في التمرير
  const loadMoreBtn = container.querySelector("#btn-catalog-more");
  const sentinel = container.querySelector("#catalog-load-more-sentinel");

  const handleLoadMore = async () => {
    if (Store.loadingMoreBooks || !Store.hasMoreBooks) return false;
    const added = await loadMoreBooks();
    if (ctx.isStale?.()) return false;

    const grid = container.querySelector("#catalog-books-grid");
    const filteredAdded = filterAndSortBooks(added, activeCatObj);

    if (grid && catState.sort === "newest" && filteredAdded.length > 0) {
      grid.insertAdjacentHTML("beforeend", filteredAdded.map(buildBookCardHtml).join(""));
      bindBookCardEvents(grid, ctx);
      refreshIcons(grid);

      const totalNow = filterAndSortBooks(Store.books, activeCatObj).length;
      const countEl = container.querySelector("#catalog-count-num");
      if (countEl) countEl.textContent = String(totalNow);
      const tabBadge = container.querySelector('[data-c-tab="books"] .badge');
      if (tabBadge) tabBadge.textContent = String(totalNow);
    } else if (added.length > 0) {
      rerenderInternal();
      return true;
    }

    if (!Store.hasMoreBooks && sentinel) {
      sentinel.remove();
      disconnectObserver();
    }
    return added.length > 0;
  };

  loadMoreBtn?.addEventListener("click", () => {
    runButtonAction(loadMoreBtn, handleLoadMore, {
      loadingText: "جاري التحميل...",
      doneText: "تم التحميل",
      burst: false,
      doneDuration: 700
    });
  });

  if (sentinel && "IntersectionObserver" in window) {
    activeLoadObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !Store.loadingMoreBooks) {
          handleLoadMore();
        }
      },
      { rootMargin: "220px" }
    );
    activeLoadObserver.observe(sentinel);
  }

  // زر إضافة الإكسسوار للسلة محمي ضد النقر المزدوج مع تحوّل حي وفرقعة
  container.querySelectorAll("[data-add-acc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = Store.accessories.find((x) => x.id === btn.getAttribute("data-add-acc"));
      if (!item) return;

      runButtonAction(
        btn,
        async () => {
          const res = await addToCart({
            id: item.id,
            type: "accessory",
            title: item.title,
            unitPrice: item.price || 0,
            image: item.imageUrl || "",
            qty: 1,
            stock: item.stock ?? item.quantity ?? item.inventory
          });
          if (res?.busy) return false;
          if (res?.error) {
            showToast("هذا المنتج غير متاح للشراء حالياً.", "warning", 2600);
            return false;
          }
          showToast(
            res?.capped ? `وصلت لأقصى كمية متاحة من «${item.title}».` : `تمت إضافة «${item.title}» إلى السلة.`,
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

  container.querySelectorAll("[data-go]").forEach((el) => {
    el.addEventListener("click", () => ctx.navigate(el.getAttribute("data-go")));
  });

  bindBookCardEvents(container, ctx);
  bindBookBundleEvents(container);
  refreshIcons(container);
}
