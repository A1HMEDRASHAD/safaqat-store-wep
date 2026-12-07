import {
  Store,
  addToCart,
  setBooksViewMode,
  loadMoreBooks,
  ensureAccessories
} from "../core/store.js";
import { buildBookCardHtml, bindBookCardEvents, buildViewModeSwitcherHtml } from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  formatCurrency,
  updateSeoMeta
} from "../core/ui.js";

let catState = {
  tab: "books", // books | accessories
  categoryId: "all",
  branchId: "all",
  tagFilter: "",
  format: "all", // all | paper | ebook
  sort: "newest" // newest | rating | price_asc
};

export async function render(container, ctx) {
  const vis = Store.settings.visibility || {};
  if (ctx.cat) catState.categoryId = ctx.cat;
  if (ctx.branch) catState.branchId = ctx.branch;
  if (ctx.tag !== undefined) catState.tagFilter = ctx.tag;
  if (ctx.tab) catState.tab = ctx.tab;
  if (vis.accessories === false && catState.tab === "accessories") catState.tab = "books";

  if (catState.tab === "accessories") {
    await ensureAccessories();
  }

  const activeCatObj = Store.categories.find((c) => c.id === catState.categoryId);
  const branches = (activeCatObj?.branches || []).filter((b) => b.visible !== false);

  updateSeoMeta({
    title: `${catState.tagFilter ? `#${catState.tagFilter}` : activeCatObj ? activeCatObj.name : Store.labels.booksSection} | ${Store.labels.siteName}`,
    description: `تصفح إصدارات ${Store.labels.siteName} بكل سهولة.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon-512.png"
  });

  let books = [...Store.books];
  if (catState.categoryId !== "all") {
    books = books.filter((b) => b.categoryId === catState.categoryId || b.category === activeCatObj?.name);
  }
  if (catState.branchId !== "all") {
    books = books.filter((b) => b.branchId === catState.branchId);
  }
  if (catState.tagFilter) {
    const lowTag = catState.tagFilter.toLowerCase();
    books = books.filter((b) => (b.tags || []).some((t) => t.toLowerCase() === lowTag));
  }
  if (catState.format === "paper") {
    books = books.filter((b) => b.availability !== "ebook_only");
  } else if (catState.format === "ebook") {
    books = books.filter((b) => b.availability !== "paper_only");
  }

  if (catState.sort === "rating") books.sort((a, b) => Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0));
  else if (catState.sort === "price_asc") books.sort((a, b) => Number(a.paperPrice || 0) - Number(b.paperPrice || 0));

  const modeClass = Store.viewMode === "shelf" ? "shelf-mode" : Store.viewMode === "list" ? "list-mode" : "";
  const currency = Store.settings.currency || "ر.س";

  container.innerHTML = `
    <!-- شريط علوي مضغوط: تبويبات الكتب/الإكسسوارات + محوّل الرفوف/الشبكي/الأفقي -->
    <div class="section-header" style="margin-bottom:0;">
      <div class="pills-strip">
        <button type="button" class="pill-btn ${catState.tab === "books" ? "active" : ""}" data-c-tab="books">
          <i data-lucide="book-open"></i>
          <span>${escapeHtml(Store.labels.booksSection)}</span>
        </button>
        ${vis.accessories !== false ? `
          <button type="button" class="pill-btn ${catState.tab === "accessories" ? "active" : ""}" data-c-tab="accessories">
            <i data-lucide="sparkles"></i>
            <span>${escapeHtml(Store.labels.accessoriesSection)}</span>
          </button>
        ` : ""}
      </div>

      ${catState.tab === "books" ? buildViewModeSwitcherHtml() : ""}
    </div>

    ${catState.tab === "books" ? `
      <!-- شريط الأقسام المتحرك يمين/يسار بدون أخذ مساحة عمودية -->
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${Store.categories.length > 0 ? `
          <div class="pills-strip">
            <button type="button" class="pill-btn ${catState.categoryId === "all" ? "active" : ""}" data-pick-cat="all">الكل</button>
            ${Store.categories.map((c) => `
              <button type="button" class="pill-btn ${catState.categoryId === c.id ? "active" : ""}" data-pick-cat="${escapeHtml(c.id)}">
                ${escapeHtml(c.name)}
              </button>
            `).join("")}
          </div>
        ` : ""}

        <!-- شريط الفروع الفرعية عند اختيار قسم له فروع -->
        ${branches.length > 0 ? `
          <div class="pills-strip">
            <button type="button" class="pill-btn ${catState.branchId === "all" ? "active" : ""}" data-pick-br="all">كل الفروع</button>
            ${branches.map((br) => `
              <button type="button" class="pill-btn ${catState.branchId === br.id ? "active" : ""}" data-pick-br="${escapeHtml(br.id)}">
                ${escapeHtml(br.name)}
              </button>
            `).join("")}
          </div>
        ` : ""}

        <!-- شريط التصفية والترتيب الخفيف -->
        <div class="pills-strip">
          <button type="button" class="pill-btn ${catState.format === "all" ? "active" : ""}" data-pick-fmt="all">ورقي ورقمي</button>
          ${vis.paperBooks !== false ? `<button type="button" class="pill-btn ${catState.format === "paper" ? "active" : ""}" data-pick-fmt="paper">ورقي</button>` : ""}
          ${vis.ebooks !== false ? `<button type="button" class="pill-btn ${catState.format === "ebook" ? "active" : ""}" data-pick-fmt="ebook">تطبيق ${escapeHtml(Store.labels.appName || "ص")}</button>` : ""}
          <button type="button" class="pill-btn ${catState.sort === "newest" ? "active" : ""}" data-pick-sort="newest">الأحدث</button>
          <button type="button" class="pill-btn ${catState.sort === "rating" ? "active" : ""}" data-pick-sort="rating">الأعلى تقييماً</button>
          <button type="button" class="pill-btn ${catState.sort === "price_asc" ? "active" : ""}" data-pick-sort="price_asc">الأقل سعراً</button>
        </div>

        ${catState.tagFilter ? `
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="badge badge-brand">الكتب تحت هاشتاج: # ${escapeHtml(catState.tagFilter)}</span>
            <button type="button" class="link-btn" id="btn-clear-tag-filter">إلغاء الهاشتاج ×</button>
          </div>
        ` : ""}
      </div>

      ${books.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="book-x"></i>
          <p>مفيش كتب مطابقة للاختيار ده حالياً.</p>
        </div>
      ` : `
        <div class="books-grid ${modeClass}">
          ${books.map(buildBookCardHtml).join("")}
        </div>
      `}

      ${Store.hasMoreBooks ? `
        <div id="catalog-load-more-sentinel" style="text-align:center;padding:8px 0;">
          <button type="button" id="btn-catalog-more" class="btn btn-ghost">
            <i data-lucide="chevrons-down"></i>
            <span>حمّل كتب أكتر</span>
          </button>
        </div>
      ` : ""}
    ` : `
      ${Store.accessories.length === 0 ? `
        <div class="glass-card empty-state"><i data-lucide="sparkles"></i><p>لا توجد إكسسوارات متوفرة حالياً.</p></div>
      ` : `
        <div class="cards-grid">
          ${Store.accessories.map((item) => `
            <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
              ${item.imageUrl
                ? `<img src="${escapeHtml(item.imageUrl)}" style="width:100%;height:185px;object-fit:cover;border-radius:14px;" alt="${escapeHtml(item.title)}" loading="lazy" />`
                : `<div style="height:150px;border-radius:14px;background:var(--bg-paper-alt);display:flex;align-items:center;justify-content:center;color:var(--brand-500);"><i data-lucide="sparkles"></i></div>`
              }
              <h3>${escapeHtml(item.title)}</h3>
              <p class="text-muted" style="font-size:0.85rem;">${escapeHtml(item.description || "")}</p>
              <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;padding-top:8px;">
                <span class="price-tag">${formatCurrency(item.price || 0, currency)}</span>
                <button type="button" class="btn btn-primary btn-sm" data-add-acc="${escapeHtml(item.id)}">
                  <i data-lucide="shopping-bag"></i><span>أضف للسلة</span>
                </button>
              </div>
            </article>
          `).join("")}
        </div>
      `}
    `}
  `;

  container.querySelectorAll("[data-c-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.tab = btn.getAttribute("data-c-tab");
      render(container, { ...ctx, tab: catState.tab });
    });
  });

  container.querySelectorAll("[data-set-vmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setBooksViewMode(btn.getAttribute("data-set-vmode"));
      render(container, { ...ctx, cat: undefined, tag: undefined });
    });
  });

  container.querySelectorAll("[data-pick-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.categoryId = btn.getAttribute("data-pick-cat");
      catState.branchId = "all";
      render(container, { ...ctx, cat: undefined, branch: undefined, tag: undefined });
    });
  });

  container.querySelectorAll("[data-pick-br]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.branchId = btn.getAttribute("data-pick-br");
      render(container, { ...ctx, cat: undefined, branch: undefined, tag: undefined });
    });
  });

  container.querySelectorAll("[data-pick-fmt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.format = btn.getAttribute("data-pick-fmt");
      render(container, { ...ctx, cat: undefined, tag: undefined });
    });
  });

  container.querySelectorAll("[data-pick-sort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catState.sort = btn.getAttribute("data-pick-sort");
      render(container, { ...ctx, cat: undefined, tag: undefined });
    });
  });

  container.querySelector("#btn-clear-tag-filter")?.addEventListener("click", () => {
    catState.tagFilter = "";
    render(container, { ...ctx, tag: "" });
  });

  // التحميل التدريجي بالزر أو تلقائياً عند الوصول للأسفل
  const triggerLoadMore = async () => {
    const added = await loadMoreBooks();
    if (added.length > 0) render(container, { ...ctx, cat: undefined, tag: undefined });
  };
  container.querySelector("#btn-catalog-more")?.addEventListener("click", triggerLoadMore);

  const sentinel = container.querySelector("#catalog-load-more-sentinel");
  if (sentinel && "IntersectionObserver" in window) {
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        obs.disconnect();
        triggerLoadMore();
      }
    }, { rootMargin: "180px" });
    obs.observe(sentinel);
  }

  container.querySelectorAll("[data-add-acc]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const item = Store.accessories.find((x) => x.id === btn.getAttribute("data-add-acc"));
      if (!item) return;
      await addToCart({
        id: item.id,
        type: "accessory",
        title: item.title,
        unitPrice: item.price || 0,
        image: item.imageUrl || "",
        qty: 1
      });
      showToast(`ضفنا «${item.title}» لسلتك!`, "success");
    });
  });

  bindBookCardEvents(container, ctx);
  refreshIcons(container);
}
