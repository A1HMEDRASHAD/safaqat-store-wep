import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  query,
  where,
  increment,
  serverTimestamp,
  loginWithGoogle,
  logoutUser
} from "../core/firebase-client.js";
import { uploadAuthorAvatar } from "../core/bridge-client.js";
import {
  Store,
  addToCart,
  updateCartQty,
  removeFromCart,
  clearCart,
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
  formatCurrency,
  formatDateArabic,
  normalizeWhatsAppNumber,
  printInvoiceDocument,
  updateSeoMeta
} from "../core/ui.js";

const ORDER_STATUS_META = {
  pending_whatsapp: { label: "بانتظار تأكيد واتساب", cls: "badge-warning", step: 1 },
  confirmed: { label: "تم التأكيد", cls: "badge-info", step: 2 },
  preparing: { label: "قيد التجهيز والتغليف", cls: "badge-brand", step: 3 },
  shipped: { label: "خرج للتوصيل", cls: "badge-info", step: 4 },
  delivered: { label: "تم التسليم", cls: "badge-success", step: 5 },
  cancelled: { label: "ملغي", cls: "badge-danger", step: 0 }
};

let hubState = {
  tab: "cart", // cart | orders | favorites | author | support | settings
  appliedCoupon: null,
  orders: [],
  tickets: [],
  ordersLoadedForUid: null,
  ticketsLoadedForUid: null
};

export async function render(container, ctx) {
  if (ctx.initialTab) {
    hubState.tab = ctx.initialTab;
  }
  if (hubState.tab === "author" && !Store.linkedAuthor) {
    hubState.tab = "cart";
  }

  updateSeoMeta({
    title: `الحساب والسلة | ${Store.labels.siteName}`,
    description: "إدارة سلة المشتريات، الطلبات والفواتير، المفضلة، الدعم الفني، وإعدادات حسابك."
  });

  if (Store.user && hubState.tab === "orders" && hubState.ordersLoadedForUid !== Store.user.uid) {
    await loadUserOrders();
  }
  if (Store.user && hubState.tab === "support" && hubState.ticketsLoadedForUid !== Store.user.uid) {
    await loadUserTickets();
  }

  renderHub(container, ctx);
}

async function loadUserOrders() {
  if (!Store.user) return;
  const q = query(collection(db, "orders"), where("userId", "==", Store.user.uid));
  const snap = await getDocs(q).catch(() => ({ docs: [] }));
  hubState.orders = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  hubState.ordersLoadedForUid = Store.user.uid;
}

async function loadUserTickets() {
  if (!Store.user) return;
  const q = query(collection(db, "support_tickets"), where("userId", "==", Store.user.uid));
  const snap = await getDocs(q).catch(() => ({ docs: [] }));
  hubState.tickets = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.updatedAt?.seconds || b.createdAt?.seconds || 0) - (a.updatedAt?.seconds || a.createdAt?.seconds || 0));
  hubState.ticketsLoadedForUid = Store.user.uid;
}

function renderHub(container, ctx) {
  const user = Store.user;
  const cartCount = Store.cart.reduce((s, i) => s + Number(i.qty || 1), 0);

  container.innerHTML = `
    <!-- بطاقة تعريف الحساب العلوية -->
    <section class="glass-card section-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:14px;">
          ${user?.photoURL
            ? `<img src="${escapeHtml(user.photoURL)}" style="width:58px;height:58px;border-radius:50%;object-fit:cover;border:2px solid #fff;" alt="" />`
            : `<div style="width:58px;height:58px;border-radius:50%;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.35rem;"><i data-lucide="user-round"></i></div>`
          }
          <div>
            <h1 style="font-size:1.25rem;">${user ? escapeHtml(user.displayName || "قارئ صفقات") : "مرحباً بك في صفقات"}</h1>
            <small class="text-muted ltr-text">
              ${user ? escapeHtml(user.email) : "سجّل دخولك لمزامنة سلتك وطلباتك ومفضلتك سحابياً"}
            </small>
          </div>
        </div>

        <div>
          ${user ? `
            <button type="button" id="btn-hub-logout" class="btn btn-ghost btn-sm">
              <i data-lucide="log-out"></i>
              <span>خروج</span>
            </button>
          ` : `
            <button type="button" id="btn-hub-login" class="btn btn-primary">
              <i data-lucide="log-in"></i>
              <span>تسجيل الدخول / إنشاء حساب عبر Google</span>
            </button>
          `}
        </div>
      </div>
    </section>

    <!-- تبويبات مركز الحساب (الكشف التدريجي) -->
    <div class="tabs-bar">
      <button type="button" class="tab-btn ${hubState.tab === "cart" ? "active" : ""}" data-hub-tab="cart">
        <i data-lucide="shopping-bag"></i>
        <span>السلة (${cartCount})</span>
      </button>
      <button type="button" class="tab-btn ${hubState.tab === "orders" ? "active" : ""}" data-hub-tab="orders">
        <i data-lucide="receipt"></i>
        <span>طلباتي وفواتيري</span>
      </button>
      <button type="button" class="tab-btn ${hubState.tab === "favorites" ? "active" : ""}" data-hub-tab="favorites">
        <i data-lucide="heart"></i>
        <span>المفضلة</span>
      </button>
      ${Store.linkedAuthor ? `
        <button type="button" class="tab-btn ${hubState.tab === "author" ? "active" : ""}" data-hub-tab="author">
          <i data-lucide="feather"></i>
          <span>لوحة المؤلف</span>
        </button>
      ` : ""}
      <button type="button" class="tab-btn ${hubState.tab === "support" ? "active" : ""}" data-hub-tab="support">
        <i data-lucide="life-buoy"></i>
        <span>الدعم الفني</span>
      </button>
      <button type="button" class="tab-btn ${hubState.tab === "settings" ? "active" : ""}" data-hub-tab="settings">
        <i data-lucide="settings"></i>
        <span>الإعدادات</span>
      </button>
    </div>

    <div id="hub-tab-panel">
      ${hubState.tab === "cart" ? renderCartTab() : ""}
      ${hubState.tab === "orders" ? renderOrdersTab() : ""}
      ${hubState.tab === "favorites" ? renderFavoritesTab() : ""}
      ${hubState.tab === "author" && Store.linkedAuthor ? renderAuthorPanelTab() : ""}
      ${hubState.tab === "support" ? renderSupportTab() : ""}
      ${hubState.tab === "settings" ? renderSettingsTab() : ""}
    </div>
  `;

  // أحداث التبويبات وتسجيل الدخول/الخروج
  container.querySelectorAll("[data-hub-tab]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      hubState.tab = btn.getAttribute("data-hub-tab");
      if (hubState.tab === "orders" && Store.user) await loadUserOrders();
      if (hubState.tab === "support" && Store.user) await loadUserTickets();
      renderHub(container, ctx);
    });
  });

  container.querySelector("#btn-hub-login")?.addEventListener("click", async () => {
    try {
      await loginWithGoogle();
      showToast("تم تسجيل الدخول بنجاح.", "success");
    } catch (err) {
      showToast(err?.message || "تعذر تسجيل الدخول.", "danger");
    }
  });

  container.querySelector("#btn-hub-logout")?.addEventListener("click", async () => {
    const ok = await confirmAction({
      title: "تسجيل الخروج",
      message: "هل تريد تسجيل الخروج من حسابك الحالي؟"
    });
    if (!ok) return;
    hubState.appliedCoupon = null;
    hubState.ordersLoadedForUid = null;
    hubState.ticketsLoadedForUid = null;
    await logoutUser();
    showToast("تم تسجيل الخروج.", "info");
  });

  if (hubState.tab === "cart") bindCartEvents(container, ctx);
  if (hubState.tab === "orders") bindOrdersEvents(container, ctx);
  if (hubState.tab === "favorites") bindFavoritesEvents(container, ctx);
  if (hubState.tab === "author" && Store.linkedAuthor) bindAuthorPanelEvents(container, ctx);
  if (hubState.tab === "support") bindSupportEvents(container, ctx);
  if (hubState.tab === "settings") bindSettingsEvents(container, ctx);

  refreshIcons(container);
}

/* ============================================================================
 * 1. تبويب السلة الذكية + محرك الكوبونات بقاعدة الكوبون الواحد + إتمام الطلب
 * ========================================================================== */

function calculateCartTotals(coupon) {
  const subtotal = Store.cart.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 1),
    0
  );

  if (!coupon) {
    return { subtotal, discount: 0, total: subtotal, eligibleAmount: 0 };
  }

  if (Number(coupon.minOrder || 0) > 0 && subtotal < Number(coupon.minOrder)) {
    return { subtotal, discount: 0, total: subtotal, eligibleAmount: 0, minNotMet: true };
  }

  let eligibleAmount = subtotal;
  if (coupon.scope === "specific_books") {
    const targetSet = new Set(coupon.targetBookIds || []);
    eligibleAmount = Store.cart
      .filter((item) => item.type === "book" && targetSet.has(item.id))
      .reduce((sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 1), 0);
  }

  if (eligibleAmount <= 0) {
    return { subtotal, discount: 0, total: subtotal, eligibleAmount: 0, noMatchingBook: true };
  }

  let discount = 0;
  if (coupon.type === "percent") {
    discount = (eligibleAmount * Number(coupon.value || 0)) / 100;
  } else {
    discount = Math.min(eligibleAmount, Number(coupon.value || 0));
  }

  discount = Math.min(eligibleAmount, Number(discount.toFixed(2)));
  const total = Math.max(0, Number((subtotal - discount).toFixed(2)));
  return { subtotal, discount, total, eligibleAmount };
}

function renderCartTab() {
  const currency = Store.settings.currency || "ر.س";

  if (Store.cart.length === 0) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="shopping-bag"></i>
        <h3>سلتك فارغة حالياً</h3>
        <p style="margin:6px 0 16px;">تصفّح أحدث الإصدارات والباكجات وأضف ما يعجبك إلى السلة.</p>
        <button type="button" class="btn btn-primary" id="btn-empty-browse">تصفّح المكتبة</button>
      </section>
    `;
  }

  const calc = calculateCartTotals(hubState.appliedCoupon);

  return `
    <div class="two-col-grid">
      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:4px;">
          <h2 class="section-title"><i data-lucide="shopping-bag"></i><span>منتجات السلة</span></h2>
          <button type="button" class="btn btn-danger btn-sm" id="btn-clear-cart">
            <i data-lucide="trash-2"></i>
            <span>تفريغ</span>
          </button>
        </div>

        ${Store.cart.map((item) => `
          <div style="display:flex;align-items:center;gap:12px;padding:10px;border-radius:var(--radius-md);background:rgba(255,255,255,0.78);border:1px solid var(--glass-border);">
            ${item.image
              ? `<img src="${escapeHtml(item.image)}" style="width:52px;height:68px;border-radius:10px;object-fit:cover;flex-shrink:0;" alt="" />`
              : `<div style="width:52px;height:68px;border-radius:10px;background:var(--bg-paper-alt);display:flex;align-items:center;justify-content:center;color:var(--brand-500);flex-shrink:0;"><i data-lucide="book"></i></div>`
            }
            <div style="flex:1;min-width:0;">
              <strong style="display:block;font-size:0.94rem;">${escapeHtml(item.title)}</strong>
              <span class="price-tag">${formatCurrency(item.unitPrice, currency)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="icon-only-btn" data-qty-delta="-1" data-cart-key="${escapeHtml(item.cartKey)}" aria-label="إنقاص">
                <i data-lucide="minus"></i>
              </button>
              <strong style="min-width:22px;text-align:center;">${item.qty || 1}</strong>
              <button type="button" class="icon-only-btn" data-qty-delta="1" data-cart-key="${escapeHtml(item.cartKey)}" aria-label="زيادة">
                <i data-lucide="plus"></i>
              </button>
              <button type="button" class="icon-only-btn" data-remove-cart="${escapeHtml(item.cartKey)}" aria-label="حذف" style="color:var(--danger);">
                <i data-lucide="x"></i>
              </button>
            </div>
          </div>
        `).join("")}
      </section>

      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:14px;">
        <h2 class="section-title"><i data-lucide="receipt"></i><span>ملخص الفاتورة والكوبون</span></h2>

        <!-- إدخال الكوبون -->
        <div class="form-group">
          <label class="form-label">هل لديك كوبون خصم؟ (كوبون واحد لكل طلب)</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="cart-coupon-input" class="form-control ltr-text" placeholder="أدخل رمز الكوبون..." />
            <button type="button" id="btn-apply-coupon" class="btn btn-dark">تطبيق</button>
          </div>
          ${hubState.appliedCoupon ? `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-radius:var(--radius-sm);background:var(--success-soft);color:var(--success);font-size:0.84rem;">
              <span>
                كوبون مفعّل: <strong>${escapeHtml(hubState.appliedCoupon.code)}</strong>
                (${hubState.appliedCoupon.scope === "specific_books" ? "خصم كتاب محدد" : "خصم عام"})
              </span>
              <button type="button" class="link-btn" id="btn-remove-coupon" style="color:var(--danger);">إزالة</button>
            </div>
          ` : ""}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:var(--radius-md);background:rgba(255,255,255,0.75);border:1px solid var(--glass-border);">
          <div style="display:flex;justify-content:space-between;">
            <span class="text-muted">المجموع الفرعي</span>
            <strong>${formatCurrency(calc.subtotal, currency)}</strong>
          </div>
          ${calc.discount > 0 ? `
            <div style="display:flex;justify-content:space-between;color:var(--success);">
              <span>قيمة الخصم</span>
              <strong>- ${formatCurrency(calc.discount, currency)}</strong>
            </div>
          ` : ""}
          <div style="display:flex;justify-content:space-between;font-size:1.15rem;padding-top:8px;border-top:1px solid var(--glass-border);">
            <strong>الإجمالي</strong>
            <strong class="text-brand">${formatCurrency(calc.total, currency)}</strong>
          </div>
        </div>

        <button type="button" id="btn-start-checkout" class="btn btn-primary btn-lg btn-block">
          <i data-lucide="file-check-2"></i>
          <span>إتمام الطلب وإنشاء الفاتورة</span>
        </button>
      </section>
    </div>
  `;
}

function bindCartEvents(container, ctx) {
  container.querySelector("#btn-empty-browse")?.addEventListener("click", () => ctx.navigate("catalog"));

  container.querySelectorAll("[data-qty-delta]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await updateCartQty(btn.getAttribute("data-cart-key"), Number(btn.getAttribute("data-qty-delta")));
      renderHub(container, ctx);
    });
  });

  container.querySelectorAll("[data-remove-cart]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await removeFromCart(btn.getAttribute("data-remove-cart"));
      renderHub(container, ctx);
    });
  });

  container.querySelector("#btn-clear-cart")?.addEventListener("click", async () => {
    const ok = await confirmAction({
      title: "تفريغ السلة",
      message: "هل تريد حذف جميع المنتجات الموجودة في سلتك الحالية؟",
      danger: true
    });
    if (!ok) return;
    hubState.appliedCoupon = null;
    await clearCart();
    renderHub(container, ctx);
  });

  container.querySelector("#btn-remove-coupon")?.addEventListener("click", () => {
    hubState.appliedCoupon = null;
    showToast("تمت إزالة الكوبون.", "info");
    renderHub(container, ctx);
  });

  // محرك التحقق من الكوبون + قاعدة الكوبون الواحد بالمقارنة
  container.querySelector("#btn-apply-coupon")?.addEventListener("click", async () => {
    const raw = container.querySelector("#cart-coupon-input").value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!raw) return showToast("أدخل رمز الكوبون أولاً.", "warning");

    try {
      const snap = await getDoc(doc(db, "coupons", raw));
      if (!snap.exists()) return showToast("رمز الكوبون غير صحيح.", "danger");
      const candidate = { code: snap.id, ...snap.data() };

      if (candidate.active === false) return showToast("هذا الكوبون موقوف حالياً.", "danger");
      if (candidate.expiresAt && Date.parse(candidate.expiresAt) <= Date.now()) {
        return showToast("انتهت صلاحية هذا الكوبون.", "danger");
      }
      if (Number(candidate.maxUses || 0) > 0 && Number(candidate.usedCount || 0) >= Number(candidate.maxUses)) {
        return showToast("تم استنفاد الحد الأقصى لاستخدام هذا الكوبون.", "danger");
      }

      const testCalc = calculateCartTotals(candidate);
      if (testCalc.minNotMet) {
        return showToast(`الحد الأدنى لتفعيل الكوبون هو ${formatCurrency(candidate.minOrder, Store.settings.currency)}.`, "warning");
      }
      if (testCalc.noMatchingBook) {
        return showToast("هذا الكوبون مخصص لكتاب غير موجود في سلتك الحالية.", "warning");
      }

      // إذا كان هناك كوبون مفعّل مسبقاً، نعرض بطاقة اختيار مقارنة التوفير (كوبون واحد فقط)
      if (hubState.appliedCoupon && hubState.appliedCoupon.code !== candidate.code) {
        const curCalc = calculateCartTotals(hubState.appliedCoupon);
        const currency = Store.settings.currency || "ر.س";
        openModal({
          title: "اختر كوبون الخصم المفضّل",
          icon: "ticket-percent",
          bodyHtml: `
            <p class="text-muted">يسمح الطلب بتطبيق كوبون واحد فقط. قارن مقدار التوفير واختر الكوبون الذي تفضله:</p>
            <div class="two-col-grid">
              <div class="glass-card section-card">
                <span class="badge badge-neutral">الكوبون الحالي</span>
                <h3 class="ltr-text" style="margin:6px 0;">${escapeHtml(hubState.appliedCoupon.code)}</h3>
                <p>التوفير: <strong class="text-brand">${formatCurrency(curCalc.discount, currency)}</strong></p>
                <button type="button" class="btn btn-ghost btn-block" id="btn-keep-old-cp" style="margin-top:10px;">الإبقاء عليه</button>
              </div>
              <div class="glass-card section-card" style="border-color:var(--brand-500);">
                <span class="badge badge-brand">الكوبون الجديد</span>
                <h3 class="ltr-text" style="margin:6px 0;">${escapeHtml(candidate.code)}</h3>
                <p>التوفير: <strong class="text-brand">${formatCurrency(testCalc.discount, currency)}</strong></p>
                <button type="button" class="btn btn-primary btn-block" id="btn-use-new-cp" style="margin-top:10px;">اعتماد الجديد</button>
              </div>
            </div>
          `
        });
        document.getElementById("btn-keep-old-cp").onclick = closeModal;
        document.getElementById("btn-use-new-cp").onclick = () => {
          hubState.appliedCoupon = candidate;
          closeModal();
          showToast(`تم اعتماد الكوبون ${candidate.code}.`, "success");
          renderHub(container, ctx);
        };
        return;
      }

      hubState.appliedCoupon = candidate;
      showToast(`تم تطبيق خصم الكوبون ${candidate.code} بنجاح!`, "success");
      renderHub(container, ctx);
    } catch (err) {
      showToast(err?.message || "تعذر التحقق من الكوبون.", "danger");
    }
  });

  // نافذة إتمام الطلب وتحديد الموقع GPS
  container.querySelector("#btn-start-checkout")?.addEventListener("click", () => {
    if (!Store.user) {
      ctx.promptLogin("يرجى تسجيل الدخول لإصدار الفاتورة وحفظ طلبك ومتابعة حالته.");
      return;
    }
    openCheckoutModal(container, ctx);
  });
}

function openCheckoutModal(container, ctx) {
  const calc = calculateCartTotals(hubState.appliedCoupon);
  const currency = Store.settings.currency || "ر.س";
  let gpsCoords = { lat: null, lng: null, mapsUrl: "" };

  openModal({
    title: "بيانات التوصيل وإصدار الفاتورة",
    icon: "map-pin",
    bodyHtml: `
      <div class="form-grid">
        <div class="form-group full-span">
          <label class="form-label">الاسم الكامل للمستلم *</label>
          <input type="text" id="chk-name" class="form-control" value="${escapeHtml(Store.user?.displayName || "")}" />
        </div>
        <div class="form-group full-span">
          <label class="form-label">رقم الهاتف / واتساب للتواصل *</label>
          <input type="tel" id="chk-phone" class="form-control ltr-text" placeholder="مثال: 9665XXXXXXXX" />
        </div>
        <div class="form-group full-span">
          <label class="form-label">المدينة والعنوان التفصيلي *</label>
          <textarea id="chk-address" class="form-control" placeholder="المدينة، الحي، الشارع، وأي معلم قريب..."></textarea>
        </div>

        <div class="form-group full-span">
          <button type="button" id="btn-detect-gps" class="btn btn-ghost btn-block">
            <i data-lucide="locate-fixed"></i>
            <span>تحديد موقعي الحالي تلقائياً (GPS) لتسريع التوصيل</span>
          </button>
          <small id="chk-gps-status" class="text-muted">اختياري — يرفق رابط خرائط جوجل الدقيق في الفاتورة والمندوب.</small>
        </div>

        <div class="form-group full-span" style="padding:12px;border-radius:var(--radius-md);background:var(--bg-paper);display:flex;justify-content:space-between;">
          <span>الإجمالي المستحق:</span>
          <strong class="text-brand" style="font-size:1.1rem;">${formatCurrency(calc.total, currency)}</strong>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-chk-cancel">إلغاء</button>
      <button type="button" class="btn btn-primary" id="btn-chk-submit">
        <i data-lucide="check-circle"></i>
        <span>اعتماد وإصدار الفاتورة</span>
      </button>
    `
  });

  document.getElementById("btn-detect-gps").onclick = () => {
    const status = document.getElementById("chk-gps-status");
    if (!navigator.geolocation) {
      status.textContent = "المتصفح لا يدعم تحديد الموقع الجغرافي.";
      return;
    }
    status.textContent = "جاري التقاط إحداثيات موقعك...";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        gpsCoords = { lat, lng, mapsUrl: `https://maps.google.com/?q=${lat},${lng}` };
        status.innerHTML = `<span style="color:var(--success);font-weight:600;">تم التقاط موقعك بنجاح (${lat}, ${lng}).</span>`;
      },
      () => {
        status.textContent = "تعذر الحصول على الموقع. تأكد من السماح بصلاحية الموقع في المتصفح.";
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  document.getElementById("btn-chk-cancel").onclick = closeModal;
  document.getElementById("btn-chk-submit").onclick = async () => {
    const name = document.getElementById("chk-name").value.trim();
    const phone = document.getElementById("chk-phone").value.trim();
    const address = document.getElementById("chk-address").value.trim();
    if (!name || !phone || !address) {
      return showToast("يرجى إكمال الاسم ورقم الهاتف والعنوان.", "warning");
    }

    const ok = await confirmAction({
      title: "تأكيد إصدار الطلب",
      message: `سيتم حفظ فاتورتك بقيمة ${formatCurrency(calc.total, currency)} ثم يمكنك تأكيدها فوراً عبر الواتساب.`
    });
    if (!ok) return;

    const btn = document.getElementById("btn-chk-submit");
    btn.disabled = true;

    const orderNumber = `SFQ-${Math.floor(100000 + Math.random() * 900000)}`;
    const orderPayload = {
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
      couponCode: hubState.appliedCoupon?.code || "",
      shippingFee: 0,
      total: calc.total,
      customer: { name, phone, address },
      location: { address, ...gpsCoords },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      const ref = await addDoc(collection(db, "orders"), orderPayload);
      if (hubState.appliedCoupon?.code) {
        await updateDoc(doc(db, "coupons", hubState.appliedCoupon.code), {
          usedCount: increment(1)
        }).catch(() => {});
      }

      const savedOrder = { id: ref.id, ...orderPayload, createdAt: new Date() };
      hubState.appliedCoupon = null;
      await clearCart();
      await loadUserOrders();
      hubState.tab = "orders";
      closeModal();
      renderHub(container, ctx);

      // فتح نافذة الفاتورة وزر التأكيد عبر الواتساب فوراً
      openInvoiceSuccessModal(savedOrder);
    } catch (err) {
      btn.disabled = false;
      showToast(err?.message || "تعذر حفظ الطلب حالياً.", "danger");
    }
  };
}

function buildWhatsAppOrderLink(order) {
  const salesDigits = normalizeWhatsAppNumber(Store.settings.salesWhatsapp || "");
  if (!salesDigits) return "";

  const currency = Store.settings.currency || "ر.س";
  const lines = [
    `السلام عليكم، أرغب بتأكيد طلبي من ${Store.labels.siteName}`,
    `رقم الفاتورة: #${order.orderNumber || order.id.slice(0, 8)}`,
    `الاسم: ${order.customer?.name || ""}`,
    `الهاتف: ${order.customer?.phone || ""}`,
    `العنوان: ${order.location?.address || order.customer?.address || ""}`
  ];

  if (order.location?.mapsUrl) {
    lines.push(`الموقع على الخريطة: ${order.location.mapsUrl}`);
  }

  lines.push("----------------");
  lines.push("تفاصيل الطلب:");
  (order.items || []).forEach((it, idx) => {
    lines.push(`${idx + 1}. ${it.title} × ${it.qty || 1} = ${formatCurrency((it.unitPrice || 0) * (it.qty || 1), currency)}`);
  });
  lines.push("----------------");
  if (order.discount > 0) {
    lines.push(`الخصم (${order.couponCode || ""}): -${formatCurrency(order.discount, currency)}`);
  }
  lines.push(`الإجمالي النهائي: ${formatCurrency(order.total || 0, currency)}`);

  return `https://wa.me/${salesDigits}?text=${encodeURIComponent(lines.join("\n"))}`;
}

function openInvoiceSuccessModal(order) {
  const waUrl = buildWhatsAppOrderLink(order);
  const currency = Store.settings.currency || "ر.س";

  openModal({
    title: `تم إنشاء الفاتورة #${order.orderNumber || order.id.slice(0, 8)}`,
    icon: "check-circle-2",
    bodyHtml: `
      <div style="text-align:center;padding:8px 0;">
        <p style="font-size:1rem;font-weight:700;color:var(--ink-900);">تم حفظ طلبك بنجاح في النظام!</p>
        <p class="text-muted" style="margin-top:6px;">
          لتسريع تجهيز طلبك والتواصل مع المندوب، اضغط الزر أدناه لإرسال تفاصيل فاتورتك تلقائياً عبر الواتساب:
        </p>
        <div style="margin:14px 0;font-size:1.35rem;font-weight:800;color:var(--brand-600);">
          ${formatCurrency(order.total || 0, currency)}
        </div>
      </div>

      ${waUrl ? `
        <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener" id="btn-wa-confirm-now" class="btn btn-success btn-lg btn-block">
          <i data-lucide="message-circle"></i>
          <span>${escapeHtml(Store.labels.confirmWhatsappBtn || "لتسريع طلبك، أكّده عبر الواتساب")}</span>
        </a>
      ` : `
        <div class="badge badge-warning" style="justify-content:center;padding:10px;">
          تم حفظ الفاتورة، وسيتواصل معك فريق المبيعات قريباً.
        </div>
      `}

      <button type="button" id="btn-modal-print-pdf" class="btn btn-ghost btn-block">
        <i data-lucide="printer"></i>
        <span>تصدير وحفظ الفاتورة PDF</span>
      </button>
    `
  });

  document.getElementById("btn-wa-confirm-now")?.addEventListener("click", () => {
    updateDoc(doc(db, "orders", order.id), {
      whatsappSentAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }).catch(() => {});
  });

  document.getElementById("btn-modal-print-pdf")?.addEventListener("click", () => {
    printInvoiceDocument(buildClientInvoicePdfHtml(order));
  });
}

/* ============================================================================
 * 2. تبويب الطلبات الجديدة والسابقة
 * ========================================================================== */

function renderOrdersTab() {
  if (!Store.user) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="lock"></i>
        <p>سجّل دخولك لعرض طلباتك السابقة والجديدة وتتبع حالتها.</p>
      </section>
    `;
  }

  if (hubState.orders.length === 0) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="receipt"></i>
        <p>لم تقم بأي طلبات حتى الآن.</p>
      </section>
    `;
  }

  const currency = Store.settings.currency || "ر.س";

  return `
    <div style="display:flex;flex-direction:column;gap:14px;">
      ${hubState.orders.map((ord) => {
        const st = ORDER_STATUS_META[ord.status] || { label: ord.status || "جديد", cls: "badge-neutral" };
        const waUrl = buildWhatsAppOrderLink(ord);
        return `
          <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <strong style="font-size:1.05rem;">فاتورة #${escapeHtml(ord.orderNumber || ord.id.slice(0, 8))}</strong>
                <div class="text-muted" style="font-size:0.8rem;">${formatDateArabic(ord.createdAt)}</div>
              </div>
              <span class="badge ${st.cls}">${st.label}</span>
            </div>

            <div style="display:flex;gap:10px;overflow-x:auto;padding-bottom:4px;">
              ${(ord.items || []).map((it) => `
                <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:var(--radius-sm);background:rgba(255,255,255,0.75);border:1px solid var(--glass-border);flex-shrink:0;">
                  ${it.image ? `<img src="${escapeHtml(it.image)}" style="width:36px;height:48px;border-radius:6px;object-fit:cover;" alt="" />` : ""}
                  <div style="font-size:0.83rem;">
                    <strong>${escapeHtml(it.title)}</strong>
                    <div class="text-muted">الكمية: ${it.qty || 1}</div>
                  </div>
                </div>
              `).join("")}
            </div>

            ${ord.adminNote ? `<div class="badge badge-info" style="width:fit-content;">ملاحظة المتابعة: ${escapeHtml(ord.adminNote)}</div>` : ""}

            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--glass-border);">
              <strong class="text-brand" style="font-size:1.08rem;">الإجمالي: ${formatCurrency(ord.total || 0, currency)}</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${ord.status === "pending_whatsapp" && waUrl ? `
                  <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener" class="btn btn-success btn-sm">
                    <i data-lucide="message-circle"></i>
                    <span>تأكيد عبر واتساب</span>
                  </a>
                ` : ""}
                <button type="button" class="btn btn-ghost btn-sm" data-pdf-ord="${ord.id}">
                  <i data-lucide="printer"></i>
                  <span>PDF</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm" data-reorder="${ord.id}">
                  <i data-lucide="rotate-ccw"></i>
                  <span>إعادة الطلب</span>
                </button>
                ${ord.status === "pending_whatsapp" ? `
                  <button type="button" class="btn btn-danger btn-sm" data-cancel-ord="${ord.id}">
                    <i data-lucide="x-circle"></i>
                    <span>إلغاء</span>
                  </button>
                ` : ""}
              </div>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function bindOrdersEvents(container, ctx) {
  container.querySelectorAll("[data-pdf-ord]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ord = hubState.orders.find((o) => o.id === btn.getAttribute("data-pdf-ord"));
      if (ord) printInvoiceDocument(buildClientInvoicePdfHtml(ord));
    });
  });

  container.querySelectorAll("[data-reorder]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ord = hubState.orders.find((o) => o.id === btn.getAttribute("data-reorder"));
      if (!ord) return;
      for (const it of (ord.items || [])) {
        await addToCart(it);
      }
      hubState.tab = "cart";
      showToast("تمت إعادة إضافة منتجات الطلب إلى سلتك.", "success");
      renderHub(container, ctx);
    });
  });

  container.querySelectorAll("[data-cancel-ord]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ordId = btn.getAttribute("data-cancel-ord");
      const ok = await confirmAction({
        title: "إلغاء الطلب",
        message: "هل تريد إلغاء هذا الطلب قبل تأكيده؟",
        danger: true
      });
      if (!ok) return;
      await updateDoc(doc(db, "orders", ordId), {
        status: "cancelled",
        updatedAt: serverTimestamp()
      });
      showToast("تم إلغاء الطلب.", "info");
      await loadUserOrders();
      renderHub(container, ctx);
    });
  });
}

/* ============================================================================
 * 3. تبويب المفضلة والمتابعات
 * ========================================================================== */

function renderFavoritesTab() {
  if (!Store.user) {
    return `<section class="glass-card empty-state"><i data-lucide="heart"></i><p>سجّل دخولك لحفظ الكتب المفضلة ومتابعة المؤلفين.</p></section>`;
  }

  const favBooks = Store.books.filter((b) => Store.favorites.has(b.id));
  const followed = Store.authors.filter((a) => Store.followedAuthors.has(a.id));

  return `
    <div style="display:flex;flex-direction:column;gap:20px;">
      <section>
        <h2 class="section-title" style="margin-bottom:12px;"><i data-lucide="heart"></i><span>كتبي المفضلة (${favBooks.length})</span></h2>
        ${favBooks.length === 0 ? `<div class="glass-card empty-state"><p>لم تضف كتباً إلى المفضلة بعد.</p></div>` : `
          <div class="books-grid">${favBooks.map(buildBookCardHtml).join("")}</div>
        `}
      </section>

      <section>
        <h2 class="section-title" style="margin-bottom:12px;"><i data-lucide="feather"></i><span>مؤلفون أتابعهم (${followed.length})</span></h2>
        ${followed.length === 0 ? `<div class="glass-card empty-state"><p>لا تتابع أي مؤلف حالياً.</p></div>` : `
          <div class="cards-grid">
            ${followed.map((a) => `
              <article class="glass-card section-card" style="display:flex;align-items:center;gap:12px;cursor:pointer;" data-go-author="${a.id}">
                ${a.avatarUrl
                  ? `<img src="${escapeHtml(a.avatarUrl)}" style="width:50px;height:50px;border-radius:50%;object-fit:cover;" alt="" />`
                  : `<div style="width:50px;height:50px;border-radius:50%;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;font-weight:800;">${escapeHtml((a.name || "م").charAt(0))}</div>`
                }
                <div><strong>${escapeHtml(a.name)}</strong><div class="text-muted" style="font-size:0.8rem;">${a.followersCount || 0} متابع</div></div>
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
  container.querySelectorAll("[data-go-author]").forEach((el) => {
    el.addEventListener("click", () => ctx.navigate(`author/${el.getAttribute("data-go-author")}`));
  });
}

/* ============================================================================
 * 4. لوحة المؤلف المرتبط (الإحصائيات + تعديل الصورة والنبذة وحسابات التواصل فقط)
 * ========================================================================== */

function renderAuthorPanelTab() {
  const au = Store.linkedAuthor;
  const myBooks = Store.books.filter((b) => b.authorId === au.id);
  const totalReads = myBooks.reduce((s, b) => s + Number(b.readsCount || 0), 0);
  const totalFavs = myBooks.reduce((s, b) => s + Number(b.favoritesCount || 0), 0);
  const socials = au.socialLinks || {};

  return `
    <div style="display:flex;flex-direction:column;gap:18px;">
      <div class="cards-grid">
        <div class="glass-card section-card">
          <small class="text-muted">أعمالك المنشورة</small>
          <div style="font-size:1.7rem;font-weight:800;color:var(--brand-600);">${myBooks.length}</div>
        </div>
        <div class="glass-card section-card">
          <small class="text-muted">إجمالي القراءات</small>
          <div style="font-size:1.7rem;font-weight:800;">${totalReads}</div>
        </div>
        <div class="glass-card section-card">
          <small class="text-muted">المتابعون / المفضلة</small>
          <div style="font-size:1.7rem;font-weight:800;">${au.followersCount || 0} / ${totalFavs}</div>
        </div>
      </div>

      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:14px;"><i data-lucide="user-cog"></i><span>تحديث ملفك كمؤلف</span></h2>
        <div class="form-grid">
          <div class="form-group full-span">
            <label class="form-label">الاسم الرسمي (مُقفل من الإدارة)</label>
            <input type="text" class="form-control" value="${escapeHtml(au.name)}" readonly />
          </div>
          <div class="form-group full-span">
            <label class="form-label">تحديث الصورة الشخصية</label>
            <input type="file" id="my-au-avatar-file" accept="image/*" class="form-control" />
            <small id="my-au-avatar-status" class="text-muted"></small>
          </div>
          <div class="form-group full-span">
            <label class="form-label">النبذة التعريفية</label>
            <textarea id="my-au-bio" class="form-control">${escapeHtml(au.bio || "")}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label">فيسبوك</label>
            <input type="url" id="my-au-fb" class="form-control ltr-text" value="${escapeHtml(socials.facebook || "")}" />
          </div>
          <div class="form-group">
            <label class="form-label">إنستغرام</label>
            <input type="url" id="my-au-ig" class="form-control ltr-text" value="${escapeHtml(socials.instagram || "")}" />
          </div>
          <div class="form-group">
            <label class="form-label">إكس (X)</label>
            <input type="url" id="my-au-x" class="form-control ltr-text" value="${escapeHtml(socials.x || "")}" />
          </div>
          <div class="form-group">
            <label class="form-label">تيك توك</label>
            <input type="url" id="my-au-tt" class="form-control ltr-text" value="${escapeHtml(socials.tiktok || "")}" />
          </div>
        </div>
        <div style="margin-top:14px;display:flex;justify-content:flex-end;">
          <button type="button" id="btn-save-my-author" class="btn btn-primary">حفظ تعديلات ملف المؤلف</button>
        </div>
      </section>

      ${myBooks.length > 0 ? `
        <section>
          <h2 class="section-title" style="margin-bottom:12px;"><i data-lucide="book-open"></i><span>إصداراتك المسجلة</span></h2>
          <div class="books-grid">${myBooks.map(buildBookCardHtml).join("")}</div>
        </section>
      ` : ""}
    </div>
  `;
}

function bindAuthorPanelEvents(container, ctx) {
  const au = Store.linkedAuthor;
  let newAvatarUrl = au.avatarUrl || "";
  let newAvatarKey = au.avatarKey || "";

  container.querySelector("#my-au-avatar-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const st = container.querySelector("#my-au-avatar-status");
    st.textContent = "جاري رفع الصورة...";
    try {
      const res = await uploadAuthorAvatar(file);
      newAvatarUrl = res.url;
      newAvatarKey = res.key;
      st.textContent = "تم رفع الصورة الجديدة بنجاح، اضغط «حفظ تعديلات ملف المؤلف».";
    } catch (err) {
      st.textContent = err.message;
      showToast(err.message, "danger");
    }
  });

  container.querySelector("#btn-save-my-author")?.addEventListener("click", async () => {
    const updates = {
      avatarUrl: newAvatarUrl,
      avatarKey: newAvatarKey,
      bio: container.querySelector("#my-au-bio").value.trim(),
      socialLinks: {
        facebook: container.querySelector("#my-au-fb").value.trim(),
        instagram: container.querySelector("#my-au-ig").value.trim(),
        x: container.querySelector("#my-au-x").value.trim(),
        tiktok: container.querySelector("#my-au-tt").value.trim()
      },
      updatedAt: serverTimestamp()
    };

    try {
      await updateDoc(doc(db, "authors", au.id), updates);
      Object.assign(au, updates);
      notifyStore();
      showToast("تم تحديث ملفك كمؤلف بنجاح.", "success");
    } catch (err) {
      showToast(err?.message || "تعذر حفظ التعديلات.", "danger");
    }
  });

  bindBookCardEvents(container, ctx);
}

/* ============================================================================
 * 5. الدعم الفني
 * ========================================================================== */

function renderSupportTab() {
  if (!Store.user) {
    return `<section class="glass-card empty-state"><i data-lucide="life-buoy"></i><p>سجّل دخولك لفتح تذكرة دعم فني ومتابعة الردود.</p></section>`;
  }

  const supportWa = normalizeWhatsAppNumber(Store.settings.supportWhatsapp || "");

  return `
    <div class="two-col-grid">
      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:14px;"><i data-lucide="message-square-plus"></i><span>فتح تذكرة دعم جديدة</span></h2>
        <div class="form-group" style="margin-bottom:10px;">
          <label class="form-label">موضوع الاستفسار *</label>
          <input type="text" id="sup-subject" class="form-control" placeholder="مثال: استفسار حول حالة الطلب أو الاشتراك" />
        </div>
        <div class="form-group" style="margin-bottom:12px;">
          <label class="form-label">التفاصيل *</label>
          <textarea id="sup-message" class="form-control" placeholder="اشرح استفسارك بوضوح..."></textarea>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="btn-create-ticket" class="btn btn-primary">إرسال التذكرة</button>
          ${supportWa ? `
            <a href="https://wa.me/${supportWa}" target="_blank" rel="noopener" class="btn btn-success">
              <i data-lucide="message-circle"></i>
              <span>واتساب الدعم</span>
            </a>
          ` : ""}
        </div>
      </section>

      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:14px;"><i data-lucide="inbox"></i><span>تذاكري السابقة (${hubState.tickets.length})</span></h2>
        ${hubState.tickets.length === 0 ? `<p class="text-muted">لا توجد تذاكر دعم مفتوحة.</p>` : `
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${hubState.tickets.map((t) => `
              <div style="padding:12px;border-radius:var(--radius-md);background:rgba(255,255,255,0.78);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;gap:10px;">
                <div>
                  <strong>${escapeHtml(t.subject)}</strong>
                  <div class="text-muted" style="font-size:0.78rem;">${formatDateArabic(t.updatedAt || t.createdAt)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="badge ${t.status === "closed" ? "badge-neutral" : t.status === "answered" ? "badge-success" : "badge-warning"}">
                    ${t.status === "closed" ? "مغلقة" : t.status === "answered" ? "تم الرد" : "قيد المراجعة"}
                  </span>
                  <button type="button" class="btn btn-ghost btn-sm" data-open-my-ticket="${t.id}">عرض</button>
                </div>
              </div>
            `).join("")}
          </div>
        `}
      </section>
    </div>
  `;
}

function bindSupportEvents(container, ctx) {
  container.querySelector("#btn-create-ticket")?.addEventListener("click", async () => {
    const subject = container.querySelector("#sup-subject").value.trim();
    const message = container.querySelector("#sup-message").value.trim();
    if (!subject || !message) return showToast("يرجى كتابة الموضوع والتفاصيل.", "warning");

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
    showToast("تم إرسال تذكرة الدعم بنجاح.", "success");
    await loadUserTickets();
    renderHub(container, ctx);
  });

  container.querySelectorAll("[data-open-my-ticket]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const t = hubState.tickets.find((x) => x.id === btn.getAttribute("data-open-my-ticket"));
      if (!t) return;
      const snap = await getDocs(collection(db, "support_tickets", t.id, "messages"));
      const msgs = snap.docs.map((d) => d.data()).sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));

      openModal({
        title: t.subject,
        icon: "life-buoy",
        bodyHtml: `
          <div style="padding:12px;border-radius:var(--radius-sm);background:var(--bg-paper);">
            <strong>رسالتك:</strong><p style="margin-top:4px;">${escapeHtml(t.message)}</p>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:240px;overflow-y:auto;">
            ${msgs.map((m) => `
              <div style="padding:10px 12px;border-radius:var(--radius-sm);background:${m.senderRole === "staff" ? "var(--brand-soft)" : "#fff"};border:1px solid var(--glass-border);">
                <small style="font-weight:700;">${escapeHtml(m.senderName || (m.senderRole === "staff" ? "فريق الدعم" : "أنت"))}</small>
                <div style="margin-top:3px;">${escapeHtml(m.text)}</div>
              </div>
            `).join("")}
          </div>
          ${t.status !== "closed" ? `<textarea id="my-tk-reply" class="form-control" placeholder="أضف رداً إضافياً..."></textarea>` : ""}
        `,
        footerHtml: t.status !== "closed" ? `<button type="button" class="btn btn-primary" id="btn-send-my-reply">إرسال الرد</button>` : ""
      });

      document.getElementById("btn-send-my-reply")?.addEventListener("click", async () => {
        const text = document.getElementById("my-tk-reply").value.trim();
        if (!text) return;
        await addDoc(collection(db, "support_tickets", t.id, "messages"), {
          text,
          senderRole: "user",
          senderName: Store.user.displayName || "المستخدم",
          createdAt: serverTimestamp()
        });
        await updateDoc(doc(db, "support_tickets", t.id), { updatedAt: serverTimestamp() });
        closeModal();
        showToast("تم إرسال ردك.", "success");
      });
    });
  });
}

/* ============================================================================
 * 6. الإعدادات وحالة اشتراك تطبيق ص والصفحات الرسمية
 * ========================================================================== */

function renderSettingsTab() {
  const sub = Store.subscription;
  const subActive = sub && sub.status === "active" && (!sub.expiresAt || Date.parse(sub.expiresAt) > Date.now());
  const appName = Store.labels.appName || "ص";
  const links = Store.settings.appLinks || {};

  return `
    <div class="two-col-grid">
      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;">
        <h2 class="section-title"><i data-lucide="crown"></i><span>حالة اشتراك تطبيق «${escapeHtml(appName)}»</span></h2>
        ${Store.user ? `
          <div style="padding:14px;border-radius:var(--radius-md);background:rgba(255,255,255,0.78);border:1px solid var(--glass-border);">
            <span class="badge ${subActive ? "badge-success" : "badge-neutral"}">
              ${subActive ? "اشتراك رقمي نشط" : "لا يوجد اشتراك رقمي نشط"}
            </span>
            ${subActive ? `
              <div style="margin-top:8px;font-size:0.9rem;">
                <div>الباقة: <strong>${escapeHtml(sub.packageName || "اشتراك مفعّل")}</strong></div>
                <div>ينتهي في: <strong>${sub.expiresAt ? formatDateArabic(sub.expiresAt) : "مفتوح"}</strong></div>
              </div>
            ` : `<p class="text-muted" style="font-size:0.86rem;margin-top:8px;">يمكنك القراءة الرقمية للاشتراكات والملفات المحلية والبودكاست عبر تطبيق «${escapeHtml(appName)}».</p>`}
          </div>
        ` : `<p class="text-muted">سجّل دخولك لمعرفة حالة اشتراكك في التطبيق.</p>`}

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${links.googlePlayEnabled && links.googlePlayUrl ? `<a href="${escapeHtml(links.googlePlayUrl)}" target="_blank" class="btn btn-primary btn-sm">Google Play</a>` : ""}
          ${links.directApkEnabled && links.directApkUrl ? `<a href="${escapeHtml(links.directApkUrl)}" target="_blank" class="btn btn-ghost btn-sm">تحميل APK</a>` : ""}
        </div>
      </section>

      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
        <h2 class="section-title"><i data-lucide="file-text"></i><span>السياسات والصفحات الرسمية</span></h2>
        <button type="button" class="btn btn-ghost btn-block" data-hub-page="about">عن الدار والمنصة</button>
        <button type="button" class="btn btn-ghost btn-block" data-hub-page="privacy">سياسة الخصوصية</button>
        <button type="button" class="btn btn-ghost btn-block" data-hub-page="terms">شروط الاستخدام</button>
        <button type="button" class="btn btn-ghost btn-block" data-hub-page="shipping">سياسة الشحن والاستبدال</button>
      </section>
    </div>
  `;
}

function bindSettingsEvents(container, ctx) {
  container.querySelectorAll("[data-hub-page]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.openOfficialPage(btn.getAttribute("data-hub-page")));
  });
}

function buildClientInvoicePdfHtml(order) {
  const currency = Store.settings.currency || "ر.س";
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const st = ORDER_STATUS_META[order.status] || { label: order.status || "جديد" };

  return `
    <div dir="rtl" style="max-width:760px;margin:0 auto;border:1px solid #E5E7EB;border-radius:16px;padding:26px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #C62828;padding-bottom:14px;margin-bottom:18px;">
        <div>
          <h1 style="font-size:20px;color:#C62828;margin:0;">${escapeHtml(siteName)}</h1>
          <p style="margin:4px 0 0;color:#6B7280;font-size:13px;">فاتورة عميل رسمية</p>
        </div>
        <div style="text-align:left;">
          <div style="font-size:17px;font-weight:800;">#${escapeHtml(order.orderNumber || order.id.slice(0, 8))}</div>
          <div style="font-size:12px;color:#6B7280;">${formatDateArabic(order.createdAt)}</div>
          <div style="font-size:12px;font-weight:700;color:#C62828;">${st.label}</div>
        </div>
      </div>

      <div style="background:#FAF7F5;padding:12px 14px;border-radius:12px;margin-bottom:18px;font-size:13px;line-height:1.8;">
        <strong>المستلم:</strong> ${escapeHtml(order.customer?.name || "—")} |
        <strong>الهاتف:</strong> ${escapeHtml(order.customer?.phone || "—")}<br/>
        <strong>العنوان:</strong> ${escapeHtml(order.location?.address || order.customer?.address || "—")}
        ${order.location?.mapsUrl ? `<br/><strong>الخريطة:</strong> ${escapeHtml(order.location.mapsUrl)}` : ""}
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
        <thead>
          <tr style="background:#C62828;color:#fff;">
            <th style="padding:10px;text-align:right;">المنتج</th>
            <th style="padding:10px;text-align:center;">الكمية</th>
            <th style="padding:10px;text-align:center;">السعر</th>
            <th style="padding:10px;text-align:left;">المجموع</th>
          </tr>
        </thead>
        <tbody>
          ${(order.items || []).map((it) => `
            <tr style="border-bottom:1px solid #E5E7EB;">
              <td style="padding:10px;">${escapeHtml(it.title)}</td>
              <td style="padding:10px;text-align:center;">${it.qty || 1}</td>
              <td style="padding:10px;text-align:center;">${formatCurrency(it.unitPrice || 0, currency)}</td>
              <td style="padding:10px;text-align:left;font-weight:700;">${formatCurrency((it.unitPrice || 0) * (it.qty || 1), currency)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>

      <div style="text-align:left;font-size:14px;line-height:1.9;">
        <div>المجموع الفرعي: <strong>${formatCurrency(order.subtotal || order.total || 0, currency)}</strong></div>
        ${order.discount ? `<div>الخصم (${escapeHtml(order.couponCode || "")}): <strong>-${formatCurrency(order.discount, currency)}</strong></div>` : ""}
        <div style="font-size:18px;color:#C62828;margin-top:6px;border-top:2px solid #E5E7EB;padding-top:8px;">
          الإجمالي النهائي: <strong>${formatCurrency(order.total || 0, currency)}</strong>
        </div>
      </div>
    </div>
  `;
}
