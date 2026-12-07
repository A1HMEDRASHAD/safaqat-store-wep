import { Store, addToCart } from "../core/store.js";
import { buildBookCardHtml, bindBookCardEvents } from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  formatCurrency,
  updateSeoMeta
} from "../core/ui.js";

let catalogState = {
  tab: "books", // books | accessories
  category: "all",
  formatFilter: "all", // all | paper | ebook
  sort: "newest",
  viewMode: "grid" // grid | list
};

export async function render(container, ctx) {
  const vis = Store.settings.visibility || {};
  if (vis.accessories === false && catalogState.tab === "accessories") {
    catalogState.tab = "books";
  }

  updateSeoMeta({
    title: `${Store.labels.booksSection} | ${Store.labels.siteName}`,
    description: `تصفح كافة الكتب والإصدارات الورقية والرقمية والإكسسوارات الأدبية في ${Store.labels.siteName}.`
  });

  const categories = Array.from(new Set(Store.books.map((b) => b.category).filter(Boolean)));
  const currency = Store.settings.currency || "ر.س";

  let books = [...Store.books];
  if (catalogState.category !== "all") {
    books = books.filter((b) => b.category === catalogState.category);
  }
  if (catalogState.formatFilter === "paper") {
    books = books.filter((b) => b.availability !== "ebook_only");
  } else if (catalogState.formatFilter === "ebook") {
    books = books.filter((b) => b.availability !== "paper_only");
  }

  if (catalogState.sort === "rating") {
    books.sort((a, b) => Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0));
  } else if (catalogState.sort === "price_asc") {
    books.sort((a, b) => Number(a.paperPrice || 0) - Number(b.paperPrice || 0));
  } else if (catalogState.sort === "price_desc") {
    books.sort((a, b) => Number(b.paperPrice || 0) - Number(a.paperPrice || 0));
  }

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <div class="tabs-bar">
        <button type="button" class="tab-btn ${catalogState.tab === "books" ? "active" : ""}" data-cat-tab="books">
          <i data-lucide="book-open"></i>
          <span>${escapeHtml(Store.labels.booksSection)} (${Store.books.length})</span>
        </button>
        ${vis.accessories !== false ? `
          <button type="button" class="tab-btn ${catalogState.tab === "accessories" ? "active" : ""}" data-cat-tab="accessories">
            <i data-lucide="sparkles"></i>
            <span>${escapeHtml(Store.labels.accessoriesSection)} (${Store.accessories.length})</span>
          </button>
        ` : ""}
      </div>

      ${catalogState.tab === "books" ? `
        <div style="display:flex;align-items:center;gap:8px;">
          <button
            type="button"
            class="icon-only-btn ${catalogState.viewMode === "grid" ? "active" : ""}"
            data-view-mode="grid"
            aria-label="عرض شبكي"
          >
            <i data-lucide="layout-grid"></i>
          </button>
          <button
            type="button"
            class="icon-only-btn ${catalogState.viewMode === "list" ? "active" : ""}"
            data-view-mode="list"
            aria-label="عرض أفقي"
          >
            <i data-lucide="list"></i>
          </button>
        </div>
      ` : ""}
    </div>

    ${catalogState.tab === "books" ? `
      <div class="glass-card section-card" style="padding:14px 16px;">
        <div class="form-grid">
          <select id="cat-filter-select" class="form-control">
            <option value="all">كل التصنيفات</option>
            ${categories.map((c) => `
              <option value="${escapeHtml(c)}" ${catalogState.category === c ? "selected" : ""}>${escapeHtml(c)}</option>
            `).join("")}
          </select>

          <select id="cat-format-select" class="form-control">
            <option value="all" ${catalogState.formatFilter === "all" ? "selected" : ""}>الورقي والرقمي معاً</option>
            ${vis.paperBooks !== false ? `<option value="paper" ${catalogState.formatFilter === "paper" ? "selected" : ""}>النسخ الورقية</option>` : ""}
            ${vis.ebooks !== false ? `<option value="ebook" ${catalogState.formatFilter === "ebook" ? "selected" : ""}>متاح رقمياً في ${escapeHtml(Store.labels.appName || "ص")}</option>` : ""}
          </select>

          <select id="cat-sort-select" class="form-control">
            <option value="newest" ${catalogState.sort === "newest" ? "selected" : ""}>الأحدث إصداراً</option>
            <option value="rating" ${catalogState.sort === "rating" ? "selected" : ""}>الأعلى تقييماً</option>
            <option value="price_asc" ${catalogState.sort === "price_asc" ? "selected" : ""}>السعر: من الأقل</option>
            <option value="price_desc" ${catalogState.sort === "price_desc" ? "selected" : ""}>السعر: من الأعلى</option>
          </select>
        </div>
      </div>

      ${books.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="book-x"></i>
          <p>لا توجد كتب مطابقة للتصفية الحالية.</p>
        </div>
      ` : `
        <div class="books-grid ${catalogState.viewMode === "list" ? "list-mode" : ""}">
          ${books.map(buildBookCardHtml).join("")}
        </div>
      `}
    ` : `
      ${Store.accessories.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="sparkles"></i>
          <p>لا توجد إكسسوارات أدبية متوفرة حالياً.</p>
        </div>
      ` : `
        <div class="cards-grid">
          ${Store.accessories.map((item) => `
            <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
              ${item.imageUrl
                ? `<img src="${escapeHtml(item.imageUrl)}" style="width:100%;height:190px;object-fit:cover;border-radius:14px;" alt="${escapeHtml(item.title)}" />`
                : `<div style="height:160px;border-radius:14px;background:var(--bg-paper-alt);display:flex;align-items:center;justify-content:center;color:var(--brand-500);"><i data-lucide="sparkles"></i></div>`
              }
              <h3>${escapeHtml(item.title)}</h3>
              <p class="text-muted" style="font-size:0.86rem;">${escapeHtml(item.description || "")}</p>
              <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;padding-top:8px;">
                <span class="price-tag">${formatCurrency(item.price || 0, currency)}</span>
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

  container.querySelectorAll("[data-cat-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catalogState.tab = btn.getAttribute("data-cat-tab");
      render(container, ctx);
    });
  });

  container.querySelectorAll("[data-view-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      catalogState.viewMode = btn.getAttribute("data-view-mode");
      render(container, ctx);
    });
  });

  container.querySelector("#cat-filter-select")?.addEventListener("change", (e) => {
    catalogState.category = e.target.value;
    render(container, ctx);
  });

  container.querySelector("#cat-format-select")?.addEventListener("change", (e) => {
    catalogState.formatFilter = e.target.value;
    render(container, ctx);
  });

  container.querySelector("#cat-sort-select")?.addEventListener("change", (e) => {
    catalogState.sort = e.target.value;
    render(container, ctx);
  });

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
      showToast(`أُضيف «${item.title}» إلى سلتك.`, "success");
    });
  });

  bindBookCardEvents(container, ctx);
  refreshIcons(container);
}
