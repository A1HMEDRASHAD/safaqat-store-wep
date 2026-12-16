import { Store, addToCart, feature } from "../core/store.js";
import { pickBookBundle, bundleTotal } from "../core/bundle-logic.js";
import { bookHref, serverAutoBundleHref } from "../core/links.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  showToast,
  formatCurrency,
  runButtonAction,
  triggerActionBurst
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

/** مشاركة رابط باكج ثابت: واجهة المشاركة الأصلية أولاً، ثم نسخ الرابط عند
 * غيابها أو فشلها (إلغاء المستخدم للمشاركة لا ينسخ شيئاً). */
export async function shareBundleLink({ title = "", text = "", url = "" } = {}, triggerBtn = null) {
  if (!url) return false;
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return true;
    } catch (err) {
      if (err?.name === "AbortError") return false;
    }
  }
  try {
    if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
    await navigator.clipboard.writeText(url);
    if (triggerBtn) triggerActionBurst(triggerBtn, "#16A34A");
    showToast("تم نسخ رابط الباكج، تقدر تشاركه دلوقتي.", "success");
    return true;
  } catch (_) {
    showToast("تعذّر نسخ رابط الباكج تلقائياً.", "warning", 3000);
    return false;
  }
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
  return buildBookBundleCardHtml(picks, { categoryName });
}

/** بطاقة باكج تلقائي لكتب محددة بعينها — تُستخدم للتشكيلة الدورية ولفتح
 * رابط مشاركة ?p=bundle&ids=... فيعرض المستلم نفس الكتب وزرّي السلة والمشاركة. */
export function buildBookBundleCardHtml(picks, { categoryName = "", shared = false } = {}) {
  const books = (Array.isArray(picks) ? picks : []).filter(Boolean);
  if (books.length === 0) return "";
  picks = books;

  const currency = Store.settings.currency || "ج.م";
  const total = bundleTotal(picks);
  const ids = picks.map((b) => b.id).join(",");
  const catLabel = categoryName || picks[1]?.category || picks[0]?.category || "";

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
            <small>${catLabel ? `تشكيلة من ${escapeHtml(catLabel)}` : "تشكيلة على ذوقنا ليك"} • ${shared ? "باكج مشترك" : "بتتغير كل يوم"}</small>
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
          <button type="button" class="btn btn-ghost" data-share-auto-bundle="${escapeHtml(ids)}" aria-label="مشاركة الباكج أو نسخ رابطه" title="مشاركة / نسخ الرابط">
            <i data-lucide="share-2"></i>
            <span>مشاركة</span>
          </button>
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
  root.querySelectorAll("[data-share-auto-bundle]").forEach((btn) => {
    if (btn.dataset.boundShareBundle === "1") return;
    btn.dataset.boundShareBundle = "1";
    btn.addEventListener("click", () => {
      const ids = (btn.getAttribute("data-share-auto-bundle") || "").split(",").filter(Boolean);
      if (ids.length === 0) return;
      const titles = ids
        .map((id) => Store.books.find((b) => b.id === id)?.title)
        .filter(Boolean);
      shareBundleLink(
        {
          title: `باكج كتب من ${Store.labels.siteName}`,
          text: titles.length ? `شوف الباكج ده: ${titles.join(" + ")}` : "شوف باكج الكتب ده",
          url: serverAutoBundleHref(ids)
        },
        btn
      );
    });
  });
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
  initBundlePhysics(root);
}

/* حركة فيزيائية منعدمة الجاذبية (من تصميم Gemini، بلا أي منطق خصم/توفير):
 * طفو مستمر للأغلفة الثلاثة بعمق مختلف + إمالة نابضة بقصور ذاتي مع المؤشر.
 * تحترم تقليل الحركة، وتتوقف خارج الشاشة أو عند إخفاء التبويب. */
const bundlePhysics = { raf: null, cards: [], reduced: null, observer: null, gx: 0, gy: 0, gvx: 0, gvy: 0, tx: 0, ty: 0, start: 0 };

function initBundlePhysics(root) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  root.querySelectorAll(".book-bundle").forEach((card) => {
    if (card.dataset.physics === "1") return;
    card.dataset.physics = "1";
    const covers = Array.from(card.querySelectorAll(".book-bundle-cover")).map((el, i) => ({
      el,
      baseRot: [9, 0, -9][i] || 0,
      baseY: [10, -6, 10][i] || 0,
      scale: i === 1 ? 1.06 : 1,
      depth: i === 1 ? 1.35 : 0.85,
      phase: i * 1.95 + Math.random()
    }));
    const item = { el: card, covers, emblem: card.querySelector(".book-bundle-emblem"), lx: 0, ly: 0, tx: 0, ty: 0, phase: Math.random() * 6 };
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      item.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      item.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    }, { passive: true });
    const leave = () => { item.tx = 0; item.ty = 0; };
    card.addEventListener("pointerleave", leave, { passive: true });
    card.addEventListener("pointerup", leave, { passive: true });
    bundlePhysics.cards.push(item);
  });
  bundlePhysics.cards = bundlePhysics.cards.filter((c) => c.el.isConnected);
  if (reduced.matches || bundlePhysics.raf !== null || bundlePhysics.cards.length === 0) return;
  bundlePhysics.start = performance.now();
  const tick = (now) => {
    bundlePhysics.cards = bundlePhysics.cards.filter((c) => c.el.isConnected);
    if (document.hidden || bundlePhysics.cards.length === 0) { bundlePhysics.raf = null; return; }
    const t = now - bundlePhysics.start;
    const scale = window.innerWidth < 768 ? 0.55 : 1;
    bundlePhysics.gvx = (bundlePhysics.gvx + (bundlePhysics.tx - bundlePhysics.gx) * 0.055) * 0.8;
    bundlePhysics.gvy = (bundlePhysics.gvy + (bundlePhysics.ty - bundlePhysics.gy) * 0.055) * 0.8;
    bundlePhysics.gx += bundlePhysics.gvx;
    bundlePhysics.gy += bundlePhysics.gvy;
    for (const card of bundlePhysics.cards) {
      card.lx += (card.tx - card.lx) * 0.11;
      card.ly += (card.ty - card.ly) * 0.11;
      const fy = Math.sin(t * 0.00105 + card.phase) * 3.8 * scale;
      const fx = Math.cos(t * 0.00078 + card.phase) * 2.2 * scale;
      card.el.style.transform = `translate3d(${fx.toFixed(2)}px,${fy.toFixed(2)}px,0) perspective(1100px) rotateX(${(-card.ly * 2.8 * scale).toFixed(2)}deg) rotateY(${(card.lx * 3.2 * scale).toFixed(2)}deg)`;
      for (const cov of card.covers) {
        const dy = Math.sin(t * 0.00145 + cov.phase) * 5.2 * cov.depth * scale;
        const dx = Math.cos(t * 0.00105 + cov.phase) * 2.4 * cov.depth * scale;
        const px = (-bundlePhysics.gx * 8 + card.lx * 10) * cov.depth * scale;
        const py = (-bundlePhysics.gy * 6 + card.ly * 7) * cov.depth * scale;
        const sway = Math.sin(t * 0.00095 + cov.phase) * 1.6 * scale;
        cov.el.style.transform = `translate3d(${(dx + px).toFixed(2)}px,${(cov.baseY + dy + py).toFixed(2)}px,0) rotate(${(cov.baseRot + sway).toFixed(2)}deg) scale(${cov.scale})`;
      }
      if (card.emblem) {
        const ey = Math.sin(t * 0.0012 + card.phase + 1) * 2.4 * scale;
        card.emblem.style.transform = `translateY(${ey.toFixed(2)}px)`;
      }
    }
    bundlePhysics.raf = requestAnimationFrame(tick);
  };
  bundlePhysics.raf = requestAnimationFrame(tick);
}

if (typeof window !== "undefined") {
  window.addEventListener("pointermove", (e) => {
    bundlePhysics.tx = Math.max(-1, Math.min(1, (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1));
    bundlePhysics.ty = Math.max(-1, Math.min(1, (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1));
  }, { passive: true });
}
