import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  increment,
  serverTimestamp,
  loginWithGoogle,
  logoutUser
} from "../core/firebase-client.js";
import { uploadAuthorMedia } from "../core/bridge-client.js";
import {
  Store,
  addToCart,
  updateCartQty,
  removeFromCart,
  clearCart,
  getAutoCouponFor,
  isVipSubscriber,
  notifyStore
} from "../core/store.js";
import { buildBookCardHtml, bindBookCardEvents } from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  openModal,
  closeModal,
  confirmAction,
  bindFormDraft,
  clearFormDraft,
  generateLongInvoiceCode,
  formatCurrency,
  formatDateArabic,
  normalizeWhatsAppNumber,
  printInvoiceDocument,
  verifiedBadgeHtml,
  updateSeoMeta
} from "../core/ui.js";

const ORDER_STEPS = [
  { key: "pending_whatsapp", label: "استلام", icon: "clock" },
  { key: "confirmed", label: "تأكيد", icon: "check" },
  { key: "preparing", label: "تجهيز", icon: "package" },
  { key: "shipped", label: "توصيل", icon: "truck" },
  { key: "delivered", label: "تسليم", icon: "home" }
];

const ORDER_STATUS_META = {
  pending_whatsapp: { label: "بانتظار تأكيدك على واتساب", cls: "badge-warning", idx: 0 },
  confirmed: { label: "اتأكّد طلبك", cls: "badge-info", idx: 1 },
  preparing: { label: "بنجهّز ونغلّف كتبك", cls: "badge-brand", idx: 2 },
  shipped: { label: "خرج مع المندوب للتوصيل", cls: "badge-info", idx: 3 },
  delivered: { label: "اتسلّم بالسلامة!", cls: "badge-success", idx: 4 },
  cancelled: { label: "ملغي", cls: "badge-danger", idx: -1 }
};

let hubState = {
  tab: "cart", // cart | orders | favorites | author | support | settings
  manualCoupon: null,
  orders: [],
  tickets: [],
  mySnippets: []
};

let unsubOrders = null;

export function cleanup() {
  if (typeof unsubOrders === "function") {
    unsubOrders();
    unsubOrders = null;
  }
}

export async function render(container, ctx) {
  cleanup();
  if (ctx.initialTab) hubState.tab = ctx.initialTab;
  if (hubState.tab === "author" && !Store.linkedAuthor) hubState.tab = "cart";

  updateSeoMeta({
    title: `حسابك والسلة | ${Store.labels.siteName}`,
    description: "إدارة سلتك، متابعة طلباتك لحظة بلحظة، مفضلتك، واشتراكك."
  });

  if (Store.user) {
    // متابعة لحظية لحالة الطلبات (تتغير فوراً عند أي إجراء من لوحة التحكم)
    const qOrd = query(collection(db, "orders"), where("userId", "==", Store.user.uid));
    unsubOrders = onSnapshot(qOrd, (snap) => {
      hubState.orders = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      if (hubState.tab === "orders") renderHub(container, ctx);
    }, () => {});

    if (hubState.tab === "support") await loadTickets();
    if (hubState.tab === "author" && Store.linkedAuthor) await loadMySnippets();
  }

  renderHub(container, ctx);
}

async function loadTickets() {
  if (!Store.user) return;
  const snap = await getDocs(query(collection(db, "support_tickets"), where("userId", "==", Store.user.uid))).catch(() => ({ docs: [] }));
  hubState.tickets = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.updatedAt?.seconds || b.createdAt?.seconds || 0) - (a.updatedAt?.seconds || a.createdAt?.seconds || 0));
}

async function loadMySnippets() {
  if (!Store.linkedAuthor) return;
  const snap = await getDocs(query(collection(db, "author_snippets"), where("authorId", "==", Store.linkedAuthor.id))).catch(() => ({ docs: [] }));
  hubState.mySnippets = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}

function getEffectiveCartCoupon() {
  return hubState.manualCoupon || getAutoCouponFor(["all", "specific_books"]);
}

function calculateCartTotals(coupon) {
  const subtotal = Store.cart.reduce((s, it) => s + Number(it.unitPrice || 0) * Number(it.qty || 1), 0);
  if (!coupon) return { subtotal, discount: 0, total: subtotal };
  if (Number(coupon.minOrder || 0) > 0 && subtotal < Number(coupon.minOrder)) {
    return { subtotal, discount: 0, total: subtotal, minNotMet: true };
  }

  let eligible = subtotal;
  if (coupon.scope === "specific_books") {
    const setIds = new Set(coupon.targetBookIds || []);
    eligible = Store.cart
      .filter((i) => i.type === "book" && setIds.has(i.id))
      .reduce((s, it) => s + Number(it.unitPrice || 0) * Number(it.qty || 1), 0);
  }
  if (eligible <= 0) return { subtotal, discount: 0, total: subtotal, noMatchingBook: true };

  let discount = coupon.type === "percent"
    ? (eligible * Number(coupon.value || 0)) / 100
    : Math.min(eligible, Number(coupon.value || 0));
  discount = Number(Math.min(eligible, discount).toFixed(2));
  return { subtotal, discount, total: Math.max(0, Number((subtotal - discount).toFixed(2))) };
}

function renderHub(container, ctx) {
  const user = Store.user;
  const vip = isVipSubscriber();
  const cartCount = Store.cart.reduce((s, i) => s + Number(i.qty || 1), 0);

  container.innerHTML = `
    <!-- بطاقة الحساب العلوية (بإطار متحرك خاص للمشتركين VIP) -->
    <section class="glass-card section-card ${vip ? "vip-shimmer-card" : ""}">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:14px;">
          <div style="position:relative;">
            ${user?.photoURL
              ? `<img src="${escapeHtml(user.photoURL)}" style="width:58px;height:58px;border-radius:50%;object-fit:cover;border:2px solid #fff;" alt="" />`
              : `<div style="width:58px;height:58px;border-radius:50%;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;"><i data-lucide="user-round"></i></div>`
            }
            ${vip ? `<span class="vip-ring"></span>` : ""}
          </div>
          <div>
            <h1 style="font-size:1.25rem;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>${user ? escapeHtml(user.displayName || "صديق صفقات") : "أهلاً بك في صفقات!"}</span>
              ${Store.linkedAuthor ? verifiedBadgeHtml("مؤلف موثّق") : ""}
              ${vip ? `<span class="badge badge-vip"><i data-lucide="crown" style="width:12px;height:12px;"></i> مشترك مميز</span>` : ""}
            </h1>
            <small class="text-muted ltr-text">
              ${user ? escapeHtml(user.email) : "سجّل دخولك عشان تحفظ سلتك وطلباتك ومفضلتك على كل أجهزتك"}
            </small>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${Store.settings.siteSubscriptionSalesEnabled !== false ? `
            <button type="button" id="btn-hub-upgrade" class="btn ${vip ? "btn-ghost" : "btn-primary"} btn-sm">
              <i data-lucide="crown"></i><span>${vip ? "رقّي اشتراكك" : "اشترك الآن"}</span>
            </button>
          ` : ""}
          ${user ? `
            <button type="button" id="btn-hub-logout" class="btn btn-ghost btn-sm">
              <i data-lucide="log-out"></i><span>خروج</span>
            </button>
          ` : `
            <button type="button" id="btn-hub-login" class="btn btn-primary">
              <i data-lucide="log-in"></i><span>دخول عبر Google</span>
            </button>
          `}
        </div>
      </div>
    </section>

    <!-- تبويبات أفقية متحركة يمين/يسار -->
    <div class="pills-strip">
      <button type="button" class="pill-btn ${hubState.tab === "cart" ? "active" : ""}" data-hub-tab="cart">
        <i data-lucide="shopping-bag"></i><span>السلة (${cartCount})</span>
      </button>
      <button type="button" class="pill-btn ${hubState.tab === "orders" ? "active" : ""}" data-hub-tab="orders">
        <i data-lucide="receipt"></i><span>طلباتي (${hubState.orders.length})</span>
      </button>
      <button type="button" class="pill-btn ${hubState.tab === "favorites" ? "active" : ""}" data-hub-tab="favorites">
        <i data-lucide="heart"></i><span>المفضلة</span>
      </button>
      ${Store.linkedAuthor ? `
        <button type="button" class="pill-btn ${hubState.tab === "author" ? "active" : ""}" data-hub-tab="author">
          <i data-lucide="feather"></i><span>لوحة المؤلف</span>
        </button>
      ` : ""}
      <button type="button" class="pill-btn ${hubState.tab === "support" ? "active" : ""}" data-hub-tab="support">
        <i data-lucide="life-buoy"></i><span>الدعم</span>
      </button>
      <button type="button" class="pill-btn ${hubState.tab === "settings" ? "active" : ""}" data-hub-tab="settings">
        <i data-lucide="settings"></i><span>الإعدادات</span>
      </button>
    </div>

    <div id="hub-content">
      ${hubState.tab === "cart" ? renderCartTab() : ""}
      ${hubState.tab === "orders" ? renderOrdersTab() : ""}
      ${hubState.tab === "favorites" ? renderFavoritesTab() : ""}
      ${hubState.tab === "author" && Store.linkedAuthor ? renderAuthorPanelTab() : ""}
      ${hubState.tab === "support" ? renderSupportTab() : ""}
      ${hubState.tab === "settings" ? renderSettingsTab() : ""}
    </div>
  `;

  container.querySelectorAll("[data-hub-tab]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      hubState.tab = btn.getAttribute("data-hub-tab");
      if (hubState.tab === "support" && Store.user) await loadTickets();
      if (hubState.tab === "author" && Store.linkedAuthor) await loadMySnippets();
      renderHub(container, ctx);
    });
  });

  container.querySelector("#btn-hub-upgrade")?.addEventListener("click", () => ctx.navigate("subscriptions"));

  container.querySelector("#btn-hub-login")?.addEventListener("click", async () => {
    try {
      await loginWithGoogle();
      showToast("نورتنا! تم تسجيل الدخول بنجاح.", "success");
    } catch (err) {
      showToast(err?.message || "تعذر الدخول حالياً.", "danger");
    }
  });

  container.querySelector("#btn-hub-logout")?.addEventListener("click", async () => {
    const ok = await confirmAction({ title: "تسجيل الخروج", message: "متأكد عايز تسجّل خروج من حسابك؟" });
    if (!ok) return;
    hubState.manualCoupon = null;
    await logoutUser();
    showToast("تم تسجيل الخروج.", "info");
  });

  if (hubState.tab === "cart") bindCartEvents(container, ctx);
  if (hubState.tab === "orders") bindOrdersEvents(container, ctx);
  if (hubState.tab === "favorites") bindFavoritesEvents(container, ctx);
  if (hubState.tab === "author" && Store.linkedAuthor) bindAuthorEvents(container, ctx);
  if (hubState.tab === "support") bindSupportEvents(container, ctx);
  if (hubState.tab === "settings") bindSettingsEvents(container, ctx);

  refreshIcons(container);
}

/* ============================================================================
 * 1. السلة الاحترافية + الكوبون التلقائي/اليدوي + إتمام الطلب
 * ========================================================================== */

function renderCartTab() {
  const currency = Store.settings.currency || "ر.س";
  if (Store.cart.length === 0) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="shopping-bag"></i>
        <h3>سلتك فاضية دلوقتي!</h3>
        <p style="margin:6px 0 16px;">خد لك لفة في أحدث الروايات والباكجات وضيف اللي يعجبك هنا.</p>
        <button type="button" class="btn btn-primary" id="btn-empty-go-cat">لفّ في المكتبة</button>
      </section>
    `;
  }

  const effectiveCoupon = getEffectiveCartCoupon();
  const calc = calculateCartTotals(effectiveCoupon);
  const isAuto = Boolean(!hubState.manualCoupon && effectiveCoupon && calc.discount > 0);

  return `
    <div class="two-col-grid">
      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
        <div class="section-header" style="margin-bottom:4px;">
          <h2 class="section-title"><i data-lucide="shopping-bag"></i><span>محتويات السلة</span></h2>
          <button type="button" class="btn btn-danger btn-sm" id="btn-clear-cart">
            <i data-lucide="trash-2"></i><span>تفريغ</span>
          </button>
        </div>

        ${Store.cart.map((it) => `
          <div style="display:flex;align-items:center;gap:11px;padding:10px;border-radius:var(--radius-md);background:rgba(255,255,255,0.82);border:1px solid var(--glass-border);">
            ${it.image
              ? `<img src="${escapeHtml(it.image)}" style="width:50px;height:66px;border-radius:10px;object-fit:cover;flex-shrink:0;" alt="" />`
              : `<div style="width:50px;height:66px;border-radius:10px;background:var(--bg-paper-alt);display:flex;align-items:center;justify-content:center;color:var(--brand-500);"><i data-lucide="book"></i></div>`
            }
            <div style="flex:1;min-width:0;">
              <strong style="display:block;font-size:0.93rem;">${escapeHtml(it.title)}</strong>
              <span class="price-tag">${formatCurrency(it.unitPrice, currency)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;">
              <button type="button" class="icon-only-btn" data-qty-d="-1" data-ck="${escapeHtml(it.cartKey)}" aria-label="إنقاص"><i data-lucide="minus"></i></button>
              <strong style="min-width:22px;text-align:center;">${it.qty || 1}</strong>
              <button type="button" class="icon-only-btn" data-qty-d="1" data-ck="${escapeHtml(it.cartKey)}" aria-label="زيادة"><i data-lucide="plus"></i></button>
              <button type="button" class="icon-only-btn" style="color:var(--danger);" data-rm-ck="${escapeHtml(it.cartKey)}" aria-label="حذف"><i data-lucide="x"></i></button>
            </div>
          </div>
        `).join("")}
      </section>

      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;">
        <h2 class="section-title"><i data-lucide="receipt"></i><span>ملخص الحساب والخصم</span></h2>

        ${isAuto ? `
          <div style="padding:10px 13px;border-radius:var(--radius-md);background:var(--success-soft);color:var(--success);font-size:0.85rem;display:flex;align-items:center;gap:8px;">
            <i data-lucide="sparkles" style="width:17px;height:17px;flex-shrink:0;"></i>
            <span>${escapeHtml(effectiveCoupon.autoMessage || `هدية ليك! اتفعّل خصم تلقائي بقيمة ${formatCurrency(calc.discount, currency)} على طلبك.`)}</span>
          </div>
        ` : ""}

        <div class="form-group">
          <label class="form-label">معاك كوبون خصم؟ (كوبون واحد لكل طلب)</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="cart-cp-inp" class="form-control ltr-text" placeholder="اكتب رمز الكوبون..." />
            <button type="button" id="btn-cart-cp-go" class="btn btn-dark">تطبيق</button>
          </div>
          ${hubState.manualCoupon ? `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:var(--radius-sm);background:var(--success-soft);color:var(--success);font-size:0.83rem;">
              <span>مفعّل: <strong>${escapeHtml(hubState.manualCoupon.code)}</strong></span>
              <button type="button" class="link-btn" id="btn-rm-cp" style="color:var(--danger);">إزالة</button>
            </div>
          ` : ""}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;padding:13px;border-radius:var(--radius-md);background:rgba(255,255,255,0.8);border:1px solid var(--glass-border);">
          <div style="display:flex;justify-content:space-between;">
            <span class="text-muted">المجموع</span>
            <strong>${formatCurrency(calc.subtotal, currency)}</strong>
          </div>
          ${calc.discount > 0 ? `
            <div style="display:flex;justify-content:space-between;color:var(--success);">
              <span>التوفير (${escapeHtml(effectiveCoupon?.code || "خصم")})</span>
              <strong>- ${formatCurrency(calc.discount, currency)}</strong>
            </div>
          ` : ""}
          <div style="display:flex;justify-content:space-between;font-size:1.15rem;padding-top:8px;border-top:1px solid var(--glass-border);">
            <strong>الإجمالي النهائي</strong>
            <strong class="text-brand">${formatCurrency(calc.total, currency)}</strong>
          </div>
        </div>

        <button type="button" id="btn-open-checkout" class="btn btn-primary btn-lg btn-block">
          <i data-lucide="file-check-2"></i>
          <span>كمّل الطلب وطلّع الفاتورة</span>
        </button>
      </section>
    </div>
  `;
}

function bindCartEvents(container, ctx) {
  container.querySelector("#btn-empty-go-cat")?.addEventListener("click", () => ctx.navigate("catalog"));

  container.querySelectorAll("[data-qty-d]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await updateCartQty(btn.getAttribute("data-ck"), Number(btn.getAttribute("data-qty-d")));
      renderHub(container, ctx);
    });
  });

  container.querySelectorAll("[data-rm-ck]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await removeFromCart(btn.getAttribute("data-rm-ck"));
      renderHub(container, ctx);
    });
  });

  container.querySelector("#btn-clear-cart")?.addEventListener("click", async () => {
    const ok = await confirmAction({ title: "تفريغ السلة", message: "تمسح كل الكتب اللي في السلة؟", danger: true });
    if (!ok) return;
    hubState.manualCoupon = null;
    await clearCart();
    renderHub(container, ctx);
  });

  container.querySelector("#btn-rm-cp")?.addEventListener("click", () => {
    hubState.manualCoupon = null;
    renderHub(container, ctx);
  });

  container.querySelector("#btn-cart-cp-go")?.addEventListener("click", async () => {
    const raw = container.querySelector("#cart-cp-inp").value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!raw) return showToast("اكتب رمز الكوبون الأول.", "warning");

    const snap = await getDoc(doc(db, "coupons", raw)).catch(() => null);
    if (!snap?.exists()) return showToast("الكوبون ده مش صحيح.", "danger");
    const candidate = { code: snap.id, ...snap.data() };
    if (candidate.active === false || (candidate.expiresAt && Date.parse(candidate.expiresAt) <= Date.now())) {
      return showToast("الكوبون ده منتهي أو موقوف.", "danger");
    }
    if (candidate.scope === "packages") return showToast("الكوبون ده خاص بباقات الاشتراك مش بالكتب.", "warning");

    const test = calculateCartTotals(candidate);
    if (test.minNotMet) return showToast(`الحد الأدنى للكوبون ${formatCurrency(candidate.minOrder, Store.settings.currency)}.`, "warning");
    if (test.noMatchingBook) return showToast("الكوبون ده لكتاب محدد مش موجود في سلتك.", "warning");

    const current = getEffectiveCartCoupon();
    if (current && current.code !== candidate.code) {
      const curCalc = calculateCartTotals(current);
      const currency = Store.settings.currency || "ر.س";
      openModal({
        title: "اختار الكوبون اللي يوفر لك أكتر",
        icon: "ticket-percent",
        bodyHtml: `
          <p class="text-muted">تقدر تستخدم كوبون واحد بس في الطلب، قارن واختار الأحسن لك:</p>
          <div class="two-col-grid">
            <div class="glass-card section-card">
              <span class="badge badge-neutral">الحالي</span>
              <h3 class="ltr-text" style="margin:6px 0;">${escapeHtml(current.code)}</h3>
              <p>توفير: <strong class="text-brand">${formatCurrency(curCalc.discount, currency)}</strong></p>
              <button type="button" class="btn btn-ghost btn-block" id="btn-keep-cp" style="margin-top:8px;">خلّيني عليه</button>
            </div>
            <div class="glass-card section-card" style="border-color:var(--brand-500);">
              <span class="badge badge-brand">الجديد</span>
              <h3 class="ltr-text" style="margin:6px 0;">${escapeHtml(candidate.code)}</h3>
              <p>توفير: <strong class="text-brand">${formatCurrency(test.discount, currency)}</strong></p>
              <button type="button" class="btn btn-primary btn-block" id="btn-pick-new-cp" style="margin-top:8px;">اعتمد الجديد</button>
            </div>
          </div>
        `
      });
      document.getElementById("btn-keep-cp").onclick = closeModal;
      document.getElementById("btn-pick-new-cp").onclick = () => {
        hubState.manualCoupon = candidate;
        closeModal();
        showToast(`اتطبّق كوبون ${candidate.code}!`, "success");
        renderHub(container, ctx);
      };
      return;
    }

    hubState.manualCoupon = candidate;
    showToast(`اتطبّق خصم ${candidate.code}!`, "success");
    renderHub(container, ctx);
  });

  container.querySelector("#btn-open-checkout")?.addEventListener("click", () => {
    if (!Store.user) return ctx.promptLogin("سجّل دخولك بجوجل عشان نطلع لك الفاتورة وتتابع توصيل طلبك لحظة بلحظة.");
    openCheckoutModal(container, ctx);
  });
}

/**
 * نافذة إتمام الطلب: تحديد GPS تلقائي أو لصق رابط موقع + حفظ تلقائي مؤقت للمسودة
 */
function openCheckoutModal(container, ctx) {
  const effectiveCoupon = getEffectiveCartCoupon();
  const calc = calculateCartTotals(effectiveCoupon);
  const currency = Store.settings.currency || "ر.س";
  const draftKey = "checkout_order";
  let gps = { lat: null, lng: null };

  openModal({
    title: "بيانات التوصيل وإصدار الفاتورة",
    icon: "map-pin",
    bodyHtml: `
      <div id="chk-form-root" class="form-grid">
        <div class="form-group full-span">
          <label class="form-label">الاسم الكامل للمستلم *</label>
          <input type="text" id="chk-name" class="form-control" value="${escapeHtml(Store.user?.displayName || "")}" />
        </div>
        <div class="form-group full-span">
          <label class="form-label">رقم الجوال / واتساب *</label>
          <input type="tel" id="chk-phone" class="form-control ltr-text" placeholder="9665XXXXXXXX" />
        </div>
        <div class="form-group full-span">
          <label class="form-label">المدينة والعنوان التفصيلي *</label>
          <textarea id="chk-address" class="form-control" placeholder="المدينة، الحي، الشارع، وأقرب معلم..."></textarea>
        </div>

        <div class="form-group full-span">
          <label class="form-label">موقع التوصيل على الخريطة</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="url" id="chk-maps-link" class="form-control ltr-text" style="flex:1;min-width:190px;" placeholder="الصق رابط الموقع هنا أو اضغط تحديد تلقائي..." />
            <button type="button" id="btn-auto-gps" class="btn btn-ghost">
              <i data-lucide="locate-fixed"></i><span>تحديد موقعي</span>
            </button>
          </div>
          <small id="chk-gps-st" class="text-muted"></small>
        </div>

        <div class="form-group full-span" style="padding:12px;border-radius:var(--radius-md);background:var(--bg-paper);display:flex;justify-content:space-between;">
          <span>الإجمالي عند الاستلام:</span>
          <strong class="text-brand" style="font-size:1.12rem;">${formatCurrency(calc.total, currency)}</strong>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-chk-c">إلغاء</button>
      <button type="button" class="btn btn-primary" id="btn-chk-go">
        <i data-lucide="check-circle"></i><span>اعتماد وإصدار الفاتورة</span>
      </button>
    `
  });

  bindFormDraft(draftKey, document.getElementById("chk-form-root"));

  document.getElementById("btn-auto-gps").onclick = () => {
    const st = document.getElementById("chk-gps-st");
    if (!navigator.geolocation) {
      st.textContent = "المتصفح مش بيدعم تحديد الموقع التلقائي.";
      return;
    }
    st.textContent = "جاري التقاط موقعك...";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gps.lat = Number(pos.coords.latitude.toFixed(6));
        gps.lng = Number(pos.coords.longitude.toFixed(6));
        const url = `https://maps.google.com/?q=${gps.lat},${gps.lng}`;
        document.getElementById("chk-maps-link").value = url;
        st.innerHTML = `<span style="color:var(--success);font-weight:600;">اتحدد موقعك بنجاح!</span>`;
      },
      () => { st.textContent = "تعذر التقاط الموقع — تقدر تلصق رابط الموقع في الخانة مباشرة."; },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  document.getElementById("btn-chk-c").onclick = closeModal;
  document.getElementById("btn-chk-go").onclick = async () => {
    const name = document.getElementById("chk-name").value.trim();
    const phone = document.getElementById("chk-phone").value.trim();
    const address = document.getElementById("chk-address").value.trim();
    const mapsUrl = document.getElementById("chk-maps-link").value.trim();

    if (!name || !phone || !address) return showToast("كمّل الاسم ورقم الجوال والعنوان.", "warning");

    const ok = await confirmAction({
      title: "اعتماد الطلب",
      message: `إصدار الفاتورة بقيمة ${formatCurrency(calc.total, currency)} (الدفع عند الاستلام)؟`
    });
    if (!ok) return;

    const btn = document.getElementById("btn-chk-go");
    btn.disabled = true;

    const orderNumber = generateLongInvoiceCode("SFQ");
    const payload = {
      orderNumber,
      userId: Store.user.uid,
      userEmail: (Store.user.email || "").toLowerCase(),
      status: "pending_whatsapp",
      paymentMode: Store.runtime.paymentModeWeb || "whatsapp_cod",
      items: Store.cart.map((i) => ({
        id: i.id,
        type: i.type,
        title: i.title,
        unitPrice: Number(i.unitPrice || 0),
        qty: Number(i.qty || 1),
        image: i.image || ""
      })),
      subtotal: calc.subtotal,
      discount: calc.discount,
      couponCode: calc.discount > 0 ? (effectiveCoupon?.code || "") : "",
      total: calc.total,
      customer: { name, phone, address },
      location: { address, mapsUrl, ...gps },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      const ref = await addDoc(collection(db, "orders"), payload);
      if (calc.discount > 0 && effectiveCoupon?.code) {
        updateDoc(doc(db, "coupons", effectiveCoupon.code), { usedCount: increment(1) }).catch(() => {});
      }
      clearFormDraft(draftKey);
      hubState.manualCoupon = null;
      await clearCart();
      hubState.tab = "orders";
      closeModal();
      renderHub(container, ctx);
      openOrderInvoiceModal({ id: ref.id, ...payload, createdAt: new Date() });
    } catch (err) {
      btn.disabled = false;
      showToast(err?.message || "تعذر حفظ الطلب.", "danger");
    }
  };
}

function buildWhatsAppLink(order) {
  const digits = normalizeWhatsAppNumber(Store.settings.salesWhatsapp || "");
  if (!digits) return "";
  const currency = Store.settings.currency || "ر.س";
  const code = String(order.orderNumber || order.id.slice(0, 12)).replace(/^#/, "");
  const lines = [
    `السلام عليكم، أرغب بتأكيد طلبي من ${Store.labels.siteName}`,
    `رقم الفاتورة: ${code}`,
    `الاسم: ${order.customer?.name || ""}`,
    `الجوال: ${order.customer?.phone || ""}`,
    `العنوان: ${order.location?.address || order.customer?.address || ""}`
  ];
  if (order.location?.mapsUrl) lines.push(`الموقع على الخريطة: ${order.location.mapsUrl}`);
  lines.push("----------------");
  (order.items || []).forEach((it, idx) => {
    lines.push(`${idx + 1}. ${it.title} × ${it.qty || 1} = ${formatCurrency((it.unitPrice || 0) * (it.qty || 1), currency)}`);
  });
  lines.push("----------------");
  if (order.discount > 0) lines.push(`الخصم (${order.couponCode || "تلقائي"}): -${formatCurrency(order.discount, currency)}`);
  lines.push(`الإجمالي النهائي: ${formatCurrency(order.total || 0, currency)}`);
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join("\n"))}`;
}

function openOrderInvoiceModal(order) {
  const code = String(order.orderNumber || order.id.slice(0, 12)).replace(/^#/, "");
  const waUrl = buildWhatsAppLink(order);
  const currency = Store.settings.currency || "ر.س";

  openModal({
    title: `فاتورتك ${code}`,
    icon: "check-circle-2",
    bodyHtml: `
      <div style="text-align:center;">
        <p style="font-weight:700;font-size:1rem;">ألف مبروك! اتحفظ طلبك بنجاح</p>
        <p class="text-muted" style="margin-top:6px;">أكّد طلبك على واتساب دلوقتي عشان نجهزه ونوصله لك في أسرع وقت:</p>
        <div style="font-size:1.35rem;font-weight:800;color:var(--brand-600);margin:12px 0;">${formatCurrency(order.total || 0, currency)}</div>
      </div>

      ${waUrl ? `
        <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener" id="btn-wa-send-order" class="btn btn-success btn-lg btn-block">
          <i data-lucide="message-circle"></i>
          <span>${escapeHtml(Store.labels.confirmWhatsappBtn || "أكّد طلبك على واتساب")}</span>
        </a>
      ` : ""}

      <button type="button" id="btn-ord-pdf-now" class="btn btn-ghost btn-block">
        <i data-lucide="printer"></i><span>احفظ الفاتورة الرسمية PDF</span>
      </button>
    `
  });

  document.getElementById("btn-wa-send-order")?.addEventListener("click", () => {
    updateDoc(doc(db, "orders", order.id), { whatsappSentAt: serverTimestamp(), updatedAt: serverTimestamp() }).catch(() => {});
  });

  document.getElementById("btn-ord-pdf-now")?.addEventListener("click", () => {
    printInvoiceDocument(buildClientOrderPdfHtml(order));
  });
}

/* ============================================================================
 * 2. طلباتي مع شريط تتبع الحالة اللحظي
 * ========================================================================== */

function renderOrdersTab() {
  if (!Store.user) return `<section class="glass-card empty-state"><i data-lucide="lock"></i><p>سجّل دخولك عشان تتابع طلباتك وفواتيرك لحظة بلحظة.</p></section>`;
  if (hubState.orders.length === 0) return `<section class="glass-card empty-state"><i data-lucide="receipt"></i><p>لسّه ما طلبتش حاجة من المتجر.</p></section>`;

  const currency = Store.settings.currency || "ر.س";

  return `
    <div style="display:flex;flex-direction:column;gap:14px;">
      ${hubState.orders.map((ord) => {
        const st = ORDER_STATUS_META[ord.status] || { label: ord.status || "جديد", cls: "badge-neutral", idx: 0 };
        const code = String(ord.orderNumber || ord.id.slice(0, 12)).replace(/^#/, "");
        const waUrl = buildWhatsAppLink(ord);
        return `
          <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <strong class="ltr-text" style="font-size:1.05rem;">${escapeHtml(code)}</strong>
                <div class="text-muted" style="font-size:0.78rem;">${formatDateArabic(ord.createdAt)}</div>
              </div>
              <span class="badge ${st.cls}">${st.label}</span>
            </div>

            <!-- شريط تتبع الحالة الاحترافي (يتحدّث لحظياً) -->
            ${st.idx >= 0 ? `
              <div class="order-stepper">
                ${ORDER_STEPS.map((step, i) => `
                  <div class="order-step ${i < st.idx ? "done" : i === st.idx ? "current" : ""}">
                    <div class="order-step-dot"><i data-lucide="${step.icon}"></i></div>
                    <span>${step.label}</span>
                  </div>
                `).join("")}
              </div>
            ` : ""}

            <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;">
              ${(ord.items || []).map((it) => `
                <div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:var(--radius-sm);background:rgba(255,255,255,0.8);border:1px solid var(--glass-border);flex-shrink:0;">
                  ${it.image ? `<img src="${escapeHtml(it.image)}" style="width:34px;height:46px;border-radius:6px;object-fit:cover;" alt="" />` : ""}
                  <div style="font-size:0.82rem;"><strong>${escapeHtml(it.title)}</strong><div class="text-muted">× ${it.qty || 1}</div></div>
                </div>
              `).join("")}
            </div>

            ${ord.adminNote ? `<div class="badge badge-info" style="width:fit-content;">تحديث الدار: ${escapeHtml(ord.adminNote)}</div>` : ""}

            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--glass-border);">
              <strong class="text-brand">${formatCurrency(ord.total || 0, currency)}</strong>
              <div style="display:flex;gap:7px;flex-wrap:wrap;">
                ${ord.status === "pending_whatsapp" && waUrl ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener" class="btn btn-success btn-sm"><i data-lucide="message-circle"></i><span>تأكيد واتساب</span></a>` : ""}
                <button type="button" class="btn btn-ghost btn-sm" data-pdf-o="${ord.id}"><i data-lucide="printer"></i><span>PDF</span></button>
                <button type="button" class="btn btn-ghost btn-sm" data-reord="${ord.id}"><i data-lucide="rotate-ccw"></i><span>اطلبه تاني</span></button>
                ${ord.status === "pending_whatsapp" ? `<button type="button" class="btn btn-danger btn-sm" data-cncl="${ord.id}">إلغاء</button>` : ""}
              </div>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function bindOrdersEvents(container, ctx) {
  container.querySelectorAll("[data-pdf-o]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ord = hubState.orders.find((o) => o.id === btn.getAttribute("data-pdf-o"));
      if (ord) printInvoiceDocument(buildClientOrderPdfHtml(ord));
    });
  });

  container.querySelectorAll("[data-reord]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ord = hubState.orders.find((o) => o.id === btn.getAttribute("data-reord"));
      if (!ord) return;
      for (const it of (ord.items || [])) await addToCart(it);
      hubState.tab = "cart";
      showToast("رجّعنا المنتجات لسلتك!", "success");
      renderHub(container, ctx);
    });
  });

  container.querySelectorAll("[data-cncl]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({ title: "إلغاء الطلب", message: "متأكد عايز تلغي الطلب ده؟", danger: true });
      if (!ok) return;
      await updateDoc(doc(db, "orders", btn.getAttribute("data-cncl")), { status: "cancelled", updatedAt: serverTimestamp() });
      showToast("تم إلغاء الطلب.", "info");
    });
  });
}

/* ============================================================================
 * 3. المفضلة والمتابعات
 * ========================================================================== */

function renderFavoritesTab() {
  if (!Store.user) return `<section class="glass-card empty-state"><i data-lucide="heart"></i><p>سجّل دخولك عشان تحفظ كتبك المفضلة.</p></section>`;
  const favBooks = Store.books.filter((b) => Store.favorites.has(b.id));
  const followed = Store.authors.filter((a) => Store.followedAuthors.has(a.id));

  return `
    <div style="display:flex;flex-direction:column;gap:20px;">
      <section>
        <h2 class="section-title" style="margin-bottom:10px;"><i data-lucide="heart"></i><span>كتبي المفضلة (${favBooks.length})</span></h2>
        ${favBooks.length === 0 ? `<div class="glass-card empty-state"><p>لسّه ما ضفتش كتب للمفضلة.</p></div>` : `<div class="books-grid">${favBooks.map(buildBookCardHtml).join("")}</div>`}
      </section>
      <section>
        <h2 class="section-title" style="margin-bottom:10px;"><i data-lucide="feather"></i><span>مؤلفون بتابعهم (${followed.length})</span></h2>
        ${followed.length === 0 ? `<div class="glass-card empty-state"><p>لسّه ما بتابعش أي مؤلف.</p></div>` : `
          <div class="cards-grid">
            ${followed.map((a) => `
              <article class="glass-card section-card" style="display:flex;align-items:center;gap:12px;cursor:pointer;padding:13px;" data-go-au="${a.id}">
                ${a.avatarUrl ? `<img src="${escapeHtml(a.avatarUrl)}" style="width:48px;height:48px;border-radius:50%;object-fit:cover;" alt="" />` : `<div style="width:48px;height:48px;border-radius:50%;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;font-weight:800;">${escapeHtml((a.name || "م").charAt(0))}</div>`}
                <div>
                  <strong style="display:flex;align-items:center;gap:4px;">${escapeHtml(a.name)} ${(a.isVerified || a.linkedEmail) ? verifiedBadgeHtml() : ""}</strong>
                  <small class="text-muted">${a.followersCount || 0} متابع</small>
                </div>
              </article>
            `).join("")}
          </div>
        `}
      </section>
    </div>
  `;
}

function bindFavoritesEvents(container, ctx) {
  bindBookCardEvents(container, ctx);
  container.querySelectorAll("[data-go-au]").forEach((el) => {
    el.addEventListener("click", () => ctx.navigate(`author/${el.getAttribute("data-go-au")}`));
  });
}

/* ============================================================================
 * 4. لوحة المؤلف المرتبط (البنر بأسلوب X + نشر المقتطفات + الإحصائيات)
 * ========================================================================== */

function renderAuthorPanelTab() {
  const au = Store.linkedAuthor;
  const myBooks = Store.books.filter((b) => b.authorId === au.id);
  const reads = myBooks.reduce((s, b) => s + Number(b.readsCount || 0), 0);
  const socials = au.socialLinks || {};

  return `
    <div style="display:flex;flex-direction:column;gap:16px;">
      <div class="cards-grid">
        <div class="glass-card section-card"><small class="text-muted">أعمالك</small><strong style="display:block;font-size:1.6rem;color:var(--brand-600);">${myBooks.length}</strong></div>
        <div class="glass-card section-card"><small class="text-muted">القراءات</small><strong style="display:block;font-size:1.6rem;">${reads}</strong></div>
        <div class="glass-card section-card"><small class="text-muted">المتابعون</small><strong style="display:block;font-size:1.6rem;">${au.followersCount || 0}</strong></div>
      </div>

      <!-- نشر مقتطف أو تحديث جديد للقراء -->
      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:10px;"><i data-lucide="quote"></i><span>انشر مقتطفاً أو تحديثاً لقرائك</span></h2>
        <textarea id="au-new-snippet" class="form-control" placeholder="شارك قراءك خاطرة أدبية أو موعد إصدارك القادم..."></textarea>
        <div style="margin-top:8px;display:flex;justify-content:flex-end;">
          <button type="button" id="btn-pub-snippet" class="btn btn-primary btn-sm"><i data-lucide="send"></i><span>نشر المقتطف</span></button>
        </div>

        ${hubState.mySnippets.length > 0 ? `
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">
            ${hubState.mySnippets.map((sn) => `
              <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-paper);display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                <div>
                  <p style="font-size:0.88rem;">${escapeHtml(sn.text || "")}</p>
                  <small class="text-muted">${formatDateArabic(sn.createdAt)} ${sn.hiddenByAdmin ? "• (مخفي من الإدارة)" : ""}</small>
                </div>
                <button type="button" class="icon-only-btn" style="color:var(--danger);" data-del-mysnip="${sn.id}"><i data-lucide="trash-2"></i></button>
              </div>
            `).join("")}
          </div>
        ` : ""}
      </section>

      <!-- تحديث صورة وبنر ونبذة وحسابات المؤلف -->
      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:12px;"><i data-lucide="user-cog"></i><span>تعديل صفحتك كمؤلف</span></h2>
        <div class="form-grid">
          <div class="form-group full-span"><label class="form-label">الاسم الرسمي (مُقفل من الإدارة)</label><input type="text" class="form-control" value="${escapeHtml(au.name)}" readonly /></div>
          <div class="form-group"><label class="form-label">تغيير الصورة الشخصية</label><input type="file" id="my-au-av" accept="image/*" class="form-control" /><small id="my-au-av-st" class="text-muted"></small></div>
          <div class="form-group"><label class="form-label">تغيير خلفية البنر (أسلوب X)</label><input type="file" id="my-au-bn" accept="image/*" class="form-control" /><small id="my-au-bn-st" class="text-muted"></small></div>
          <div class="form-group full-span"><label class="form-label">النبذة التعريفية</label><textarea id="my-au-bio" class="form-control">${escapeHtml(au.bio || "")}</textarea></div>
          <div class="form-group"><label class="form-label">فيسبوك</label><input type="url" id="my-au-fb" class="form-control ltr-text" value="${escapeHtml(socials.facebook || "")}" /></div>
          <div class="form-group"><label class="form-label">إنستغرام</label><input type="url" id="my-au-ig" class="form-control ltr-text" value="${escapeHtml(socials.instagram || "")}" /></div>
          <div class="form-group"><label class="form-label">إكس (X)</label><input type="url" id="my-au-x" class="form-control ltr-text" value="${escapeHtml(socials.x || "")}" /></div>
          <div class="form-group"><label class="form-label">تيك توك</label><input type="url" id="my-au-tt" class="form-control ltr-text" value="${escapeHtml(socials.tiktok || "")}" /></div>
        </div>
        <div style="margin-top:12px;display:flex;justify-content:flex-end;">
          <button type="button" id="btn-save-my-au" class="btn btn-primary">حفظ التعديلات</button>
        </div>
      </section>
    </div>
  `;
}

function bindAuthorEvents(container, ctx) {
  const au = Store.linkedAuthor;
  let avatarUrl = au.avatarUrl || "";
  let avatarKey = au.avatarKey || "";
  let bannerUrl = au.bannerUrl || "";
  let bannerKey = au.bannerKey || "";

  container.querySelector("#btn-pub-snippet")?.addEventListener("click", async () => {
    const text = container.querySelector("#au-new-snippet").value.trim();
    if (!text) return showToast("اكتب المقتطف الأول.", "warning");
    await addDoc(collection(db, "author_snippets"), {
      authorId: au.id,
      authorName: au.name,
      authorEmail: (Store.user.email || "").toLowerCase(),
      text,
      hiddenByAdmin: false,
      createdAt: serverTimestamp()
    });
    showToast("اتنشر مقتطفك في صفحتك!", "success");
    await loadMySnippets();
    renderHub(container, ctx);
  });

  container.querySelectorAll("[data-del-mysnip]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({ title: "حذف المقتطف", message: "تمسح المقتطف ده؟", danger: true });
      if (!ok) return;
      await deleteDoc(doc(db, "author_snippets", btn.getAttribute("data-del-mysnip")));
      await loadMySnippets();
      renderHub(container, ctx);
    });
  });

  container.querySelector("#my-au-av")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const st = container.querySelector("#my-au-av-st");
    st.textContent = "جاري الرفع...";
    try {
      const res = await uploadAuthorMedia(file);
      avatarUrl = res.url;
      avatarKey = res.key;
      st.textContent = "اترفعت الصورة، اضغط حفظ التعديلات.";
    } catch (err) { st.textContent = err.message; }
  });

  container.querySelector("#my-au-bn")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const st = container.querySelector("#my-au-bn-st");
    st.textContent = "جاري رفع البنر...";
    try {
      const res = await uploadAuthorMedia(file);
      bannerUrl = res.url;
      bannerKey = res.key;
      st.textContent = "اترفع البنر، اضغط حفظ التعديلات.";
    } catch (err) { st.textContent = err.message; }
  });

  container.querySelector("#btn-save-my-au")?.addEventListener("click", async () => {
    const updates = {
      avatarUrl,
      avatarKey,
      bannerUrl,
      bannerKey,
      bio: container.querySelector("#my-au-bio").value.trim(),
      socialLinks: {
        facebook: container.querySelector("#my-au-fb").value.trim(),
        instagram: container.querySelector("#my-au-ig").value.trim(),
        x: container.querySelector("#my-au-x").value.trim(),
        tiktok: container.querySelector("#my-au-tt").value.trim()
      },
      updatedAt: serverTimestamp()
    };
    await updateDoc(doc(db, "authors", au.id), updates);
    Object.assign(au, updates);
    notifyStore();
    showToast("اتحدثت صفحتك بنجاح!", "success");
  });
}

/* ============================================================================
 * 5. الدعم الفني والإعدادات
 * ========================================================================== */

function renderSupportTab() {
  if (!Store.user) return `<section class="glass-card empty-state"><i data-lucide="life-buoy"></i><p>سجّل دخولك عشان تقدر تبعت تذكرة دعم فني وتتابع الرد.</p></section>`;
  const wa = normalizeWhatsAppNumber(Store.settings.supportWhatsapp || "");

  return `
    <div class="two-col-grid">
      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:12px;"><i data-lucide="message-square-plus"></i><span>كلمنا لو محتاج مساعدة</span></h2>
        <div class="form-group" style="margin-bottom:8px;"><label class="form-label">الموضوع *</label><input type="text" id="sup-sub" class="form-control" /></div>
        <div class="form-group" style="margin-bottom:10px;"><label class="form-label">التفاصيل *</label><textarea id="sup-msg" class="form-control"></textarea></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="btn-sup-send" class="btn btn-primary">إرسال</button>
          ${wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener" class="btn btn-success"><i data-lucide="message-circle"></i><span>واتساب الدعم</span></a>` : ""}
        </div>
      </section>

      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:12px;"><i data-lucide="inbox"></i><span>تذاكرك (${hubState.tickets.length})</span></h2>
        ${hubState.tickets.length === 0 ? `<p class="text-muted">مفيش تذاكر سابقة.</p>` : `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${hubState.tickets.map((t) => `
              <div style="padding:11px;border-radius:var(--radius-sm);background:var(--bg-paper);display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div><strong>${escapeHtml(t.subject)}</strong><div class="text-muted" style="font-size:0.78rem;">${formatDateArabic(t.updatedAt || t.createdAt)}</div></div>
                <span class="badge ${t.status === "answered" ? "badge-success" : "badge-warning"}">${t.status === "answered" ? "تم الرد" : t.status === "closed" ? "مغلقة" : "قيد المراجعة"}</span>
              </div>
            `).join("")}
          </div>
        `}
      </section>
    </div>
  `;
}

function bindSupportEvents(container, ctx) {
  container.querySelector("#btn-sup-send")?.addEventListener("click", async () => {
    const subject = container.querySelector("#sup-sub").value.trim();
    const message = container.querySelector("#sup-msg").value.trim();
    if (!subject || !message) return showToast("اكتب الموضوع والتفاصيل.", "warning");
    await addDoc(collection(db, "support_tickets"), {
      userId: Store.user.uid,
      userName: Store.user.displayName || "مستخدم",
      userEmail: (Store.user.email || "").toLowerCase(),
      subject,
      message,
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    showToast("وصلت رسالتك وهنرد عليك قريب!", "success");
    await loadTickets();
    renderHub(container, ctx);
  });
}

function renderSettingsTab() {
  const vip = isVipSubscriber();
  const appName = Store.labels.appName || "ص";
  return `
    <div class="two-col-grid">
      <section class="glass-card section-card ${vip ? "vip-shimmer-card" : ""}" style="display:flex;flex-direction:column;gap:10px;">
        <h2 class="section-title"><i data-lucide="crown"></i><span>اشتراك تطبيق «${escapeHtml(appName)}»</span></h2>
        <p class="text-muted" style="font-size:0.88rem;">
          ${vip
            ? `باقتك النشطة: <strong>${escapeHtml(Store.subscription?.packageName || "مفعّلة")}</strong> — صالحة حتى <strong>${Store.subscription?.expiresAt ? formatDateArabic(Store.subscription.expiresAt) : "مفتوح"}</strong>.`
            : `اشترك في تطبيق «${escapeHtml(appName)}» وافتح كل الكتب الرقمية بدون حدود!`
          }
        </p>
        <button type="button" id="btn-set-go-subs" class="btn btn-primary btn-sm" style="width:fit-content;">
          <span>${vip ? "رقّي اشتراكك" : "شوف الباقات واشترك"}</span>
        </button>
      </section>

      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:8px;">
        <h2 class="section-title"><i data-lucide="file-text"></i><span>الصفحات والسياسات</span></h2>
        <button type="button" class="btn btn-ghost btn-block" data-hub-pg="about">عن الدار</button>
        <button type="button" class="btn btn-ghost btn-block" data-hub-pg="privacy">سياسة الخصوصية</button>
        <button type="button" class="btn btn-ghost btn-block" data-hub-pg="terms">شروط الاستخدام</button>
        <button type="button" class="btn btn-ghost btn-block" data-hub-pg="shipping">الشحن والاستبدال</button>
      </section>
    </div>
  `;
}

function bindSettingsEvents(container, ctx) {
  container.querySelector("#btn-set-go-subs")?.addEventListener("click", () => ctx.navigate("subscriptions"));
  container.querySelectorAll("[data-hub-pg]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.openOfficialPage(btn.getAttribute("data-hub-pg")));
  });
}

/**
 * فاتورة PDF مؤسسية للعميل مع رابط موقع التوصيل القابل للضغط
 */
function buildClientOrderPdfHtml(order) {
  const currency = Store.settings.currency || "ر.س";
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const brandColor = Store.branding.primaryColor || "#C62828";
  const logoUrl = Store.branding.logoUrl || "";
  const code = String(order.orderNumber || order.id.slice(0, 12)).replace(/^#/, "");
  const st = ORDER_STATUS_META[order.status] || { label: order.status || "جديد" };
  const mapsUrl = order.location?.mapsUrl || "";

  return `
    <div dir="rtl" style="max-width:780px;margin:0 auto;border:1px solid #E5DFDD;border-radius:18px;overflow:hidden;font-family:'IBM Plex Sans Arabic',sans-serif;">
      <div style="background:${brandColor};color:#fff;padding:22px 26px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" style="height:42px;width:auto;object-fit:contain;" />` : ""}
          <div>
            <h1 style="font-size:19px;margin:0;color:#fff;">${escapeHtml(siteName)}</h1>
            <div style="font-size:12px;opacity:0.9;">فاتورة عميل رسمية معتمدة</div>
          </div>
        </div>
        <div style="text-align:left;">
          <div style="font-size:16px;font-weight:800;" dir="ltr">${escapeHtml(code)}</div>
          <div style="font-size:12px;">${formatDateArabic(order.createdAt)}</div>
          <div style="font-size:12px;font-weight:700;">${st.label}</div>
        </div>
      </div>

      <div style="padding:22px 26px;">
        <div style="background:#FAF7F5;border:1px solid #EFE7E4;border-radius:12px;padding:13px;margin-bottom:18px;font-size:13px;line-height:1.9;">
          <strong>المستلم:</strong> ${escapeHtml(order.customer?.name || "—")} |
          <strong>الجوال:</strong> <span dir="ltr">${escapeHtml(order.customer?.phone || "—")}</span><br/>
          <strong>العنوان:</strong> ${escapeHtml(order.location?.address || order.customer?.address || "—")}
          ${mapsUrl ? `<br/><a href="${escapeHtml(mapsUrl)}" style="color:${brandColor};font-weight:700;text-decoration:underline;">فتح موقع التوصيل على خرائط جوجل</a>` : ""}
        </div>

        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
          <thead>
            <tr style="background:#FAF7F5;border-bottom:2px solid ${brandColor};">
              <th style="padding:10px;text-align:right;">المنتج</th>
              <th style="padding:10px;text-align:center;">الكمية</th>
              <th style="padding:10px;text-align:center;">السعر</th>
              <th style="padding:10px;text-align:left;">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            ${(order.items || []).map((it) => `
              <tr style="border-bottom:1px solid #EFE7E4;">
                <td style="padding:10px;">${escapeHtml(it.title)}</td>
                <td style="padding:10px;text-align:center;">${it.qty || 1}</td>
                <td style="padding:10px;text-align:center;">${formatCurrency(it.unitPrice || 0, currency)}</td>
                <td style="padding:10px;text-align:left;font-weight:700;">${formatCurrency((it.unitPrice || 0) * (it.qty || 1), currency)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>

        <div style="text-align:left;font-size:14px;line-height:1.9;border-top:2px solid #EFE7E4;padding-top:12px;">
          <div>المجموع الفرعي: <strong>${formatCurrency(order.subtotal || order.total || 0, currency)}</strong></div>
          ${order.discount > 0 ? `<div style="color:#15803D;">التوفير (${escapeHtml(order.couponCode || "تلقائي")}): <strong>-${formatCurrency(order.discount, currency)}</strong></div>` : ""}
          <div style="font-size:18px;color:${brandColor};margin-top:4px;">الإجمالي النهائي: <strong>${formatCurrency(order.total || 0, currency)}</strong></div>
        </div>
      </div>
    </div>
  `;
}
