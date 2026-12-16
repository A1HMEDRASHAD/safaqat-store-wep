import { Store, addToCart, feature } from "../core/store.js";
import { pickBookBundle, bundleTotal } from "../core/bundle-logic.js";
import { bookHref } from "../core/links.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  showToast,
  formatCurrency,
  runButtonAction
} from "../core/ui.js";

/* باكجات عشوائية دورية: تتغير كل يوم، وكل رجوع للمتجر يقدّم تشكيلة جديدة
 * (عدّاد زيارة في الجلسة)، وكل موضع بالصفحة له باكجه المختلف بلا تكرار كتب. */
let visitCount = 0;
try {
  visitCount = Number(sessionStorage.getItem("safaqat_bundle_visit") || 0) + 1;
  sessionStorage.setItem("safaqat_bundle_visit", String(visitCount));
} catch (_) {
  visitCount = Math.floor(Math.random() * 100000);
}

const shownByPage = new Map();

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/**
 * يبني بطاقة باكج لموضع معين.
 * pageKey يميّز الصفحة حتى لا تتكرر الكتب بين باكجاتها، ويُصفَّر عند أول موضع.
 */
export function buildBookBundleHtml({ pageKey = "home", slot = 0, books = null, categoryName = "" } = {}) {
  if (!feature("store.section.paperBooks")) return "";
  if (slot === 0) shownByPage.set(pageKey, new Set());
  const exclude = shownByPage.get(pageKey) || new Set();
  const picks = pickBookBundle(books || Store.books, {
    seedKey: `${todayKey()}|v${visitCount}|${pageKey}|${slot}|${categoryName}`,
    excludeIds: exclude
  });
  if (picks.length < 3) return "";
  picks.forEach((b) => exclude.add(b.id));
  shownByPage.set(pageKey, exclude);

  const currency = Store.settings.currency || "ج.م";
  const total = bundleTotal(picks);
  const ids = picks.map((b) => b.id).join(",");
  const catLabel = categoryName || picks[1].category || "";

  return `
    <section class="glass-card book-bundle" aria-label="باكج كتب مقترح">
      <div class="book-bundle-fan" aria-hidden="true">
        ${picks.map((b) => `
          <a class="book-bundle-cover" href="${escapeHtml(bookHref(b.id))}" tabindex="-1">
            ${b.coverUrl
              ? `<img src="${escapeHtml(safeUrl(b.coverUrl))}" alt="" loading="lazy" />`
              : `<span class="book-cover-placeholder"><i data-lucide="book-open"></i></span>`}
          </a>
        `).join("")}
        <div class="book-bundle-emblem">
          <span class="book-bundle-emblem-icon"><i data-lucide="shopping-cart"></i></span>
          <span class="book-bundle-emblem-text">
            <strong>إيه رأيك تاخدهم مع بعض؟</strong>
            <small>${catLabel ? `تشكيلة من ${escapeHtml(catLabel)}` : "تشكيلة على ذوقنا ليك"} • بتتغير كل يوم</small>
          </span>
        </div>
      </div>
      <div class="book-bundle-body">
        <ul class="book-bundle-list">
          ${picks.map((b) => `
            <li>
              <a href="${escapeHtml(bookHref(b.id))}">${escapeHtml(b.title)}</a>
              <span class="book-bundle-price">${formatCurrency(b.paperPrice, currency)}</span>
            </li>
          `).join("")}
        </ul>
        <div class="book-bundle-foot">
          <span class="book-bundle-total">
            <small>الإجمالي من غير خصم، كل كتاب بسعره</small>
            <strong>${formatCurrency(total, currency)}</strong>
          </span>
          <button type="button" class="btn btn-primary" data-add-bundle="${escapeHtml(ids)}">
            <i data-lucide="shopping-cart"></i>
            <span>حطّهم في السلة</span>
          </button>
        </div>
      </div>
    </section>
  `;
}

export function bindBookBundleEvents(root) {
  root.querySelectorAll("[data-add-bundle]").forEach((btn) => {
    if (btn.dataset.boundBundle === "1") return;
    btn.dataset.boundBundle = "1";
    btn.addEventListener("click", () => {
      const ids = (btn.getAttribute("data-add-bundle") || "").split(",").filter(Boolean);
      const books = ids
        .map((id) => Store.books.find((b) => b.id === id))
        .filter(Boolean);
      if (books.length === 0) return;
      runButtonAction(
        btn,
        async () => {
          let added = 0;
          const failed = [];
          for (const book of books) {
            const res = await addToCart({
              id: book.id,
              type: "book",
              title: book.title,
              unitPrice: book.paperPrice || 0,
              image: book.coverUrl || "",
              qty: 1,
              paperStock: book.paperStock
            });
            if (res?.error) failed.push(book.title);
            else added++;
          }
          if (added === 0) {
            showToast("الباكج ده مش متاح للشراء الورقي حالياً.", "warning", 3000);
            return false;
          }
          showToast(
            failed.length
              ? `اتحط ${added} من الباكج في السلة، و«${failed.join("» و«")}» مش متاح حالياً.`
              : "الباكج كله بقى في سلتك، كل كتاب بسعره ومن غير خصم.",
            failed.length ? "warning" : "success",
            3400
          );
          return true;
        },
        {
          loadingText: "بنحطهم في السلة...",
          doneText: "بقوا في السلة",
          doneIcon: "check",
          doneDuration: 1200,
          burst: true,
          burstColor: "#16A34A"
        }
      );
    });
  });
  refreshIcons(root);
}
