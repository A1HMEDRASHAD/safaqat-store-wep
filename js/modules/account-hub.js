import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  increment,
  serverTimestamp,
  writeBatch,
  loginWithGoogle,
  logoutUser
} from "../core/firebase-client.js";
import {
  uploadAuthorMedia, deleteFromBridge, requestInvoiceEmail, createOnlinePaymentSession,
  createBookOrderViaBridge, cancelAutoRenewViaBridge, getPaymentsConfig, getShippingConfig, quoteShipping,
  clearPendingPaymentSession, previewCouponViaBridge, cancelOrderViaBridge, markOrderWhatsappSentViaBridge
} from "../core/bridge-client.js";
import { resetAssistantSessionState } from "./assistant-view.js";
import { calculateCouponTotals, couponWindowError } from "../core/coupon-logic.js";
import { orderCurrencySymbol } from "../core/currency.js";
import { invoiceEmailOutcomeText } from "../core/invoice-email.js";
import { buildOrderWhatsAppText } from "../core/checkout-messages.js";
import {
  MAX_ADDRESSES, normalizeAddress, validateAddress, sortAddresses,
  defaultAddress, planDefaultChange, planDelete, canAddAddress,
  addressFullLine, addressTitle, addressToCheckout, safeMapsUrl, detectCurrentLocation
} from "../core/address-book.js";
import { authorAvatarSrc } from "../core/author-avatar.js";
import { isStrictlyVerifiedAuthor } from "../core/public-book.js";
import {
  normalizeShippingConfig, normalizeQuote, quoteErrorMessage,
  regionsFor, citiesFor, etaText
} from "../core/shipping.js";
import { searchZones, groupZones, zoneLabel } from "../core/zone-search.js";
import { canPayOnline, onlinePaymentChoiceHtml, ONLINE_PAYMENT_LABEL } from "../core/online-payment.js";
import {
  Store,
  addToCart,
  updateCartQty,
  removeFromCart,
  clearCart,
  getAutoCouponFor,
  isVipSubscriber,
  notifyStore,
  feature
} from "../core/store.js";
import {
  sanitizeCart,
  validateCheckoutCart,
  buildOrderIdentity,
  isValidGuestContact
} from "../core/cart-logic.js";
import { buildBookCardHtml, bindBookCardEvents } from "./home-view.js";
import {
  getSavedPersona,
  getPersonaUpdatedAt,
  savePersona,
  getPersonaMeta,
  buildPersonaSwitchHtml,
  getAssistantPrefs,
  saveAssistantPrefs
} from "./assistant-avatars.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  safeCount,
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
  updateSeoMeta,
  runButtonAction,
  triggerActionBurst,
  buildOfficialPdfTemplate,
  getSocialMeta
} from "../core/ui.js";

const ORDER_STEPS = [
  { key: "pending_whatsapp", label: "استلام", icon: "clock" },
  { key: "confirmed", label: "تأكيد", icon: "check" },
  { key: "preparing", label: "تجهيز", icon: "package" },
  { key: "shipped", label: "توصيل", icon: "truck" },
  { key: "delivered", label: "تسليم", icon: "home" }
];

const ORDER_STATUS_META = {
  pending_whatsapp: { label: "بانتظار تأكيد الطلب عبر واتساب", cls: "badge-warning", icon: "message-circle", idx: 0 },
  pending_payment: { label: "بانتظار الدفع الإلكتروني", cls: "badge-warning", icon: "credit-card", idx: 0 },
  confirmed: { label: "تم تأكيد طلبك", cls: "badge-info", icon: "check-circle-2", idx: 1 },
  preparing: { label: "جاري تجهيز وتغليف كتبك", cls: "badge-brand", icon: "package", idx: 2 },
  shipped: { label: "خرج مع المندوب للتوصيل", cls: "badge-info", icon: "truck", idx: 3 },
  delivered: { label: "تم التسليم بالسلامة", cls: "badge-success", icon: "home", idx: 4 },
  cancelled: { label: "ملغي", cls: "badge-danger", icon: "x-circle", idx: -1 }
};

const PAYMENT_MODE_LABELS = {
  whatsapp_cod: "الدفع عند الاستلام", // قيمة قديمة للتوافق
  cod: "الدفع عند الاستلام",
  bank_transfer: "تحويل بنكي",
  online: ONLINE_PAYMENT_LABEL
};

const MAX_AUTHOR_IMAGE_BYTES = 8 * 1024 * 1024;

let hubState = {
  tab: "cart", // cart | orders | favorites | author | support | settings
  manualCoupon: null,
  shippingFlatEgp: 0,
  shippingKnown: false,
  shippingConfig: null,
  shippingConfigError: "",
  shippingSelection: (() => { try { return JSON.parse(localStorage.getItem("safaqat_shipping_selection") || "{}"); } catch (_) { return {}; } })(),
  shippingQuote: null,
  orders: [],
  addresses: [],
  addressesUid: null,
  tickets: [],
  mySnippets: []
};

let unsubOrders = null;
let trackedHubUid = null;
let lastOrdersSig = "";
let shippingRefreshInflight = null;
let shippingLastAttemptAt = 0;
const SHIPPING_RETRY_COOLDOWN_MS = 15000;

function ordersSignature(list) {
  return (list || []).map((o) => `${o.id}:${o.status || ""}:${o.paymentStatus || ""}:${o.updatedAt?.seconds || o.createdAt?.seconds || 0}:${o.total ?? ""}`).join("|");
}

export function cleanup() {
  if (typeof unsubOrders === "function") {
    unsubOrders();
    unsubOrders = null;
  }
}

export async function render(container, ctx) {
  cleanup();

  const currentUid = Store.user?.uid || null;
  if (trackedHubUid !== currentUid) {
    trackedHubUid = currentUid;
    hubState.orders = [];
    hubState.addresses = [];
    hubState.addressesUid = null;
    lastOrdersSig = "";
    hubState.tickets = [];
    hubState.mySnippets = [];
    hubState.manualCoupon = null;
  }

  if (ctx.initialTab) hubState.tab = ctx.initialTab;
  if (hubState.tab === "author" && !Store.linkedAuthor) hubState.tab = "cart";

  updateSeoMeta({
    title: `حسابك والسلة | ${Store.labels.siteName}`,
    description: "إدارة سلتك، متابعة طلباتك لحظة بلحظة، مفضلتك، واشتراكك.",
    robots: "noindex, nofollow"
  });

  if (Store.user) {
    // متابعة لحظية لحالة الطلبات وتحديث عدّاد التبويب دائماً حتى من التبويبات الأخرى
    const qOrd = query(collection(db, "orders"), where("userId", "==", Store.user.uid));
    unsubOrders = onSnapshot(
      qOrd,
      (snap) => {
        if (!container.isConnected || ctx.isStale?.()) return;
        const nextOrders = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        const nextSig = ordersSignature(nextOrders);
        if (nextSig === lastOrdersSig) return;
        lastOrdersSig = nextSig;
        hubState.orders = nextOrders;

        const ordersCountEl = container.querySelector("#hub-orders-tab-count");
        if (ordersCountEl) ordersCountEl.textContent = String(hubState.orders.length);
        const quickOrdersEl = container.querySelector("[data-hub-quick-orders]");
        if (quickOrdersEl) quickOrdersEl.textContent = String(hubState.orders.length);

        if (hubState.tab === "orders") {
          renderHubContentOnly(container, ctx);
        }
      },
      () => {}
    );

    if (hubState.tab === "support") await loadTickets();
    if (hubState.tab === "addresses") await loadAddresses().catch(() => {});
    if (hubState.tab === "author" && Store.linkedAuthor) await loadMySnippets();
    if (ctx.isStale?.()) return;
  }

  renderHub(container, ctx);
}

async function loadTickets() {
  if (!Store.user) return;
  const snap = await getDocs(
    query(collection(db, "support_tickets"), where("userId", "==", Store.user.uid), limit(50))
  ).catch(() => ({ docs: [] }));
  hubState.tickets = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.updatedAt?.seconds || b.createdAt?.seconds || 0) - (a.updatedAt?.seconds || a.createdAt?.seconds || 0));
}

async function loadMySnippets() {
  if (!Store.linkedAuthor) return;
  const snap = await getDocs(
    query(collection(db, "author_snippets"), where("authorId", "==", Store.linkedAuthor.id), limit(60))
  ).catch(() => ({ docs: [] }));
  hubState.mySnippets = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}

function getEffectiveCartCoupon() {
  return hubState.manualCoupon ||
    getAutoCouponFor(["all", "specific_books", "categories", "branches"]);
}

/* رسم الشحن الحالي من إعداد الجسر الخادمي (عرض فقط؛ الحسم عند الجسر).
 * محمي بـ single-flight وفترة تهدئة عند الفشل، ويحدّث ملخص السلة موضعياً بلا إعادة رسم الصفحة كلها. */
let shippingRefreshTried = false;
async function refreshShippingConfig(container, ctx, { force = false } = {}) {
  if (shippingRefreshInflight) return shippingRefreshInflight;
  const now = Date.now();
  if (!force && shippingRefreshTried) return hubState.shippingFlatEgp;
  if (!force && hubState.shippingConfigError && now - shippingLastAttemptAt < SHIPPING_RETRY_COOLDOWN_MS) {
    return hubState.shippingFlatEgp;
  }
  shippingLastAttemptAt = now;
  shippingRefreshTried = true;
  shippingRefreshInflight = (async () => {
    try {
      const [pay, ship] = await Promise.allSettled([getPaymentsConfig(), getShippingConfig()]);
      let updated = false;
      if (pay.status === "fulfilled") {
        hubState.shippingFlatEgp = Math.max(0, Number(pay.value?.shipping?.flatEgp) || 0);
        hubState.shippingKnown = true;
        updated = true;
      }
      if (ship.status === "fulfilled") {
        hubState.shippingConfig = normalizeShippingConfig(ship.value);
        const pr = profileRegion();
        if (pr.country && !hubState.shippingSelection?.country) saveShippingSelection(pr);
        hubState.shippingConfigError = "";
        updated = true;
      } else {
        hubState.shippingConfigError = ship.reason?.message || "تعذر قراءة مناطق الشحن.";
        shippingRefreshTried = false; // يسمح بمحاولة لاحقة بعد انقضاء فترة التهدئة أو عند فتح إتمام الطلب فقط
      }
      if (updated && container?.isConnected && hubState.tab === "cart") {
        patchCartShippingSummary(container);
      }
      return hubState.shippingFlatEgp;
    } finally {
      shippingRefreshInflight = null;
    }
  })();
  return shippingRefreshInflight;
}

function patchCartShippingSummary(container) {
  const row = container?.querySelector("#cart-shipping-summary");
  if (!row) return;
  const currency = Store.settings.currency || "ج.م";
  const effectiveCoupon = getEffectiveCartCoupon();
  const calc = calculateCartTotals(effectiveCoupon);
  const labelEl = container.querySelector("#cart-shipping-label");
  const valEl = container.querySelector("#cart-shipping-value");
  const etaEl = container.querySelector("#cart-shipping-eta");
  const errEl = container.querySelector("#cart-shipping-err");
  const totalLabelEl = container.querySelector("#cart-total-label");
  const totalValEl = container.querySelector("#cart-total-value");
  if (labelEl) {
    labelEl.textContent = `الشحن${hubState.shippingSelection?.country ? ` (${[hubState.shippingSelection.country, hubState.shippingSelection.region, hubState.shippingSelection.city].filter(Boolean).join(" — ")})` : ""}`;
  }
  if (valEl) {
    valEl.textContent = hubState.shippingQuote?.available
      ? formatCurrency(hubState.shippingQuote.price, currency)
      : hubState.shippingQuote ? "يُؤكَّد لاحقاً"
      : "يُحسب باختيار الدولة والمحافظة والمدينة عند إتمام الطلب";
  }
  const eta = hubState.shippingQuote?.available ? etaText(hubState.shippingQuote.etaDaysMin, hubState.shippingQuote.etaDaysMax) : "";
  if (etaEl) {
    etaEl.textContent = eta;
    etaEl.classList.toggle("hidden", !eta);
  }
  const errMsg = hubState.shippingQuote && !hubState.shippingQuote.available ? hubState.shippingQuote.message : "";
  if (errEl) {
    errEl.textContent = errMsg;
    errEl.classList.toggle("hidden", !errMsg);
  }
  if (totalLabelEl) totalLabelEl.textContent = hubState.shippingQuote?.available ? "الإجمالي النهائي" : "الإجمالي قبل الشحن النهائي";
  if (totalValEl) totalValEl.textContent = formatCurrency(calc.total, currency);
}

function syncHubCounters(container) {
  const cartCount = Store.cart.reduce((s, i) => s + safeCount(i.qty), 0);
  const quickCart = container.querySelector("[data-hub-quick-cart]");
  if (quickCart) quickCart.textContent = String(cartCount);
  const tabCart = container.querySelector("#hub-cart-tab-count");
  if (tabCart) tabCart.textContent = String(cartCount);
  const quickOrders = container.querySelector("[data-hub-quick-orders]");
  if (quickOrders) quickOrders.textContent = String(hubState.orders.length);
  const tabOrders = container.querySelector("#hub-orders-tab-count");
  if (tabOrders) tabOrders.textContent = String(hubState.orders.length);
  const quickFavs = container.querySelector("[data-hub-quick-favs]");
  if (quickFavs) quickFavs.textContent = String(Store.favorites?.size || 0);
}

function renderHubContentOnly(container, ctx) {
  const content = container?.querySelector("#hub-content");
  if (!content) {
    renderHub(container, ctx);
    return;
  }
  syncHubCounters(container);
  container.querySelectorAll("[data-hub-tab]").forEach((btn) => {
    const isActive = btn.getAttribute("data-hub-tab") === hubState.tab;
    if (btn.classList.contains("pill-btn")) {
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    }
  });
  if (hubState.tab === "cart") content.innerHTML = renderCartTab();
  else if (hubState.tab === "orders") content.innerHTML = renderOrdersTab();
  else if (hubState.tab === "favorites") content.innerHTML = renderFavoritesTab();
  else if (hubState.tab === "addresses") content.innerHTML = renderAddressesTab();
  else if (hubState.tab === "author" && Store.linkedAuthor) content.innerHTML = renderAuthorPanelTab();
  else if (hubState.tab === "support") content.innerHTML = renderSupportTab();
  else if (hubState.tab === "settings") content.innerHTML = renderSettingsTab();

  if (hubState.tab === "cart") bindCartEvents(container, ctx);
  if (hubState.tab === "orders") bindOrdersEvents(container, ctx);
  if (hubState.tab === "favorites") bindFavoritesEvents(container, ctx);
  if (hubState.tab === "addresses") bindAddressesEvents(container, ctx);
  if (hubState.tab === "author" && Store.linkedAuthor) bindAuthorEvents(container, ctx);
  if (hubState.tab === "support") bindSupportEvents(container, ctx);
  if (hubState.tab === "settings") bindSettingsEvents(container, ctx);
  refreshIcons(content);
}

/* اقتباس شحن خادمي للاختيار الحالي؛ null إن لم يكتمل الاختيار بعد. */
async function refreshShippingQuote(items) {
  const sel = hubState.shippingSelection || {};
  if (!sel.country && !sel.region && !sel.city) { hubState.shippingQuote = null; return null; }
  try {
    const data = await quoteShipping({ ...sel, items: items || Store.cart });
    hubState.shippingQuote = normalizeQuote(data);
  } catch (err) {
    hubState.shippingQuote = { available: false, blocked: err?.status === 403,
      price: null, message: quoteErrorMessage(err), errorStatus: err?.status || 0 };
  }
  return hubState.shippingQuote;
}

function saveShippingSelection(sel) {
  hubState.shippingSelection = sel;
  try { localStorage.setItem("safaqat_shipping_selection", JSON.stringify(sel)); } catch (_) {}
}

function zoneSearchHtml(id, sel = {}) {
  const label = [sel.country, sel.region, sel.city].filter(Boolean).join(" — ");
  return `<div class="zone-search" data-zone-search="${id}">
    <div class="zone-search-input-wrap"><i data-lucide="search"></i>
      <input type="search" id="${id}" class="form-control zone-search-input" role="combobox" aria-expanded="false" aria-controls="${id}-list" aria-autocomplete="list" autocomplete="off"
        placeholder="اكتب مدينتك أو محافظتك أو بلدك…" value="${escapeHtml(label)}" />
      <button type="button" class="zone-search-clear" data-zone-clear aria-label="مسح المنطقة">×</button>
    </div>
    <div id="${id}-list" class="zone-search-list hidden" role="listbox"></div>
    ${label ? `<div class="zone-search-selected"><i data-lucide="map-pin"></i><span>${escapeHtml(label)}</span></div>` : ""}
  </div>`;
}
function bindZoneSearch(scope, id, onPick) {
  const wrap = scope.querySelector(`[data-zone-search="${id}"]`);
  const input = wrap?.querySelector(`#${id}`), list = wrap?.querySelector(`#${id}-list`);
  if (!wrap || !input || !list) return;
  let results = [], active = -1;
  const close = () => { list.classList.add("hidden"); input.setAttribute("aria-expanded", "false"); active = -1; };
  const paint = () => {
    const q = input.value.trim();
    results = searchZones(hubState.shippingConfig?.zones || [], q, 30);
    if (!q) { list.innerHTML = `<div class="zone-search-empty">ابدأ بكتابة اسم مدينتك أو محافظتك أو بلدك في أي مكان بالعالم، وسنقترح عليك المناطق المطابقة.</div>`; }
    else if (!results.length) { list.innerHTML = `<button type="button" class="zone-search-option" role="option" data-zone-freetext="1" aria-selected="false">
          <i data-lucide="map-pin"></i><span><strong>استخدم «${escapeHtml(q)}» كمنطقتي</strong>
          <small>الطلب متاح من أي منطقة؛ سعر الشحن يُؤكَّد معك من الدار</small></span></button>`;
      list.querySelector("[data-zone-freetext]")?.addEventListener("pointerdown", async (e) => {
        e.preventDefault(); input.value = q; close();
        await onPick({ country: q, region: "", city: "", freeText: true }, null);
      }); }
    else {
      let idx = 0;
      list.innerHTML = groupZones(results).map((g) => `
        <div class="zone-search-group">${escapeHtml([g.country, g.region].filter(Boolean).join(" — "))}</div>
        ${g.zones.map((z) => `<button type="button" class="zone-search-option" role="option" id="${id}-opt-${idx}" data-zone-idx="${idx++}" aria-selected="false">
          <i data-lucide="map-pin"></i><span><strong>${escapeHtml(z.city || z.region || z.countryName || z.country)}</strong>
          <small>${escapeHtml(zoneLabel(z))}${z.configured && z.enabled && !z.blocked ? "" : " • سعر الشحن لم يُضبط بعد"}</small></span></button>`).join("")}`).join("");
      list.querySelectorAll("[data-zone-idx]").forEach((b) => b.addEventListener("pointerdown", (e) => {
        e.preventDefault(); pick(results[Number(b.dataset.zoneIdx)]);
      }));
    }
    list.classList.remove("hidden"); input.setAttribute("aria-expanded", "true"); refreshIcons(list);
  };
  const pick = async (z) => {
    if (!z) return;
    const sel = { zoneId: z.id, country: z.countryName || z.country, region: z.region || "", city: z.city || "" };
    input.value = zoneLabel(z); close();
    await onPick(sel, z);
  };
  input.addEventListener("focus", paint);
  input.addEventListener("input", () => { active = -1; paint(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return close();
    if (!results.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); paint();
      active = e.key === "ArrowDown" ? Math.min(results.length - 1, active + 1) : Math.max(0, active - 1);
      list.querySelectorAll(".zone-search-option").forEach((o, i) => o.setAttribute("aria-selected", i === active ? "true" : "false"));
      list.querySelector(`#${id}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
      input.setAttribute("aria-activedescendant", `${id}-opt-${active}`);
    } else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(results[active]); }
  });
  wrap.querySelector("[data-zone-clear]")?.addEventListener("click", async () => {
    input.value = ""; close(); await onPick({}, null); input.focus();
  });
  const onOutsidePointerDown = (e) => {
    if (!wrap.isConnected) {
      document.removeEventListener("pointerdown", onOutsidePointerDown);
      return;
    }
    if (!wrap.contains(e.target)) close();
  };
  document.addEventListener("pointerdown", onOutsidePointerDown);
}
function paymentInfoLabel(ord) {
  const mode = String(ord?.paymentMode || ord?.paymentMethod || "").toLowerCase();
  const paid = ord?.paymentStatus === "paid" || ord?.status === "paid";
  const status = paid ? "مدفوع" : mode.includes("cod") || mode.includes("whatsapp") ? "يُدفع عند الاستلام" : "قيد الانتظار";
  const txn = mode.includes("paypal") ? String(ord?.paypalCaptureId || ord?.paymentId || ord?.paypalOrderId || "") : "";
  return { status, txn };
}
function profileRegion() { return Store.userProfile?.shippingRegion || {}; }
async function saveProfileRegion(sel) {
  saveShippingSelection(sel);
  if (Store.user?.uid) {
    await setDoc(doc(db, "users", Store.user.uid), { shippingRegion: sel, updatedAt: serverTimestamp() }, { merge: true });
    Store.userProfile = { ...(Store.userProfile || {}), shippingRegion: sel };
  }
}
function calculateCartTotals(coupon, cartOverride = null) {
  const cleanCart = sanitizeCart(cartOverride || Store.cart).map((it) => {
    if (it.categoryId && it.branchId) return it;
    const book = (Store.books || []).find((b) => b.id === it.id);
    return book
      ? { ...it, categoryId: it.categoryId || book.categoryId || "", branchId: it.branchId || book.branchId || "" }
      : it;
  });
  const ship = hubState.shippingQuote?.available ? hubState.shippingQuote.price : 0;
  return calculateCouponTotals(coupon, cleanCart, ship, Store.settings.currencyCode);
}

function subRemainingDays() {
  const exp = Store.subscription?.expiresAt;
  if (!exp) return null;
  const ms = Date.parse(exp) - Date.now();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.ceil(ms / 86400000));
}

function renderHub(container, ctx) {
  refreshShippingConfig(container, ctx);
  const user = Store.user;
  const vip = isVipSubscriber();
  const cartCount = Store.cart.reduce((s, i) => s + safeCount(i.qty), 0);

  container.innerHTML = `
    <!-- بطاقة الحساب العلوية المنظمة -->
    <section class="glass-card section-card account-profile-card ${vip ? "vip-shimmer-card" : ""}">
      <div class="account-profile-main">
        <div class="account-profile-identity">
          <div class="vip-avatar-wrap account-avatar-wrap">
            ${(Store.userProfile?.avatarUrl||Store.userProfile?.photoURL||user?.photoURL||user?.providerData?.find(p=>p?.photoURL)?.photoURL)
              ? `<img src="${escapeHtml(safeUrl(Store.userProfile?.avatarUrl||Store.userProfile?.photoURL||user.photoURL||user.providerData?.find(p=>p?.photoURL)?.photoURL))}" referrerpolicy="no-referrer" onerror="this.remove()" class="account-profile-photo" alt="" />`
              : `<div class="account-profile-photo account-profile-fallback"><i data-lucide="user-round"></i></div>`
            }
            ${vip ? `<span class="vip-ring"></span><span class="vip-crown" aria-hidden="true"><svg viewBox="0 0 32 24" width="30" height="22" aria-hidden="true"><defs><linearGradient id="vipPlatHub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#dfe6ee"/><stop offset=".75" stop-color="#aeb9c6"/><stop offset="1" stop-color="#eef2f6"/></linearGradient></defs><path d="M4 20h24M5 20L3.5 8.5 10 13l6-8.5L22 13l6.5-4.5L27 20z" fill="url(#vipPlatHub)" stroke="#7d8898" stroke-width="1.1" stroke-linejoin="round"/><circle cx="16" cy="14.5" r="2.1" fill="#C4324B" stroke="#A3243A" stroke-width=".6"/><circle cx="8.6" cy="16.6" r="1.1" fill="#cfd8e2"/><circle cx="23.4" cy="16.6" r="1.1" fill="#cfd8e2"/></svg></span>` : ""}
          </div>
          <div style="min-width:0;">
            <h1 style="font-size:1.25rem;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>${user ? escapeHtml(user.displayName || "صديق صفقات") : "أهلاً بك في صفقات"}</span>
              ${isStrictlyVerifiedAuthor(Store.linkedAuthor) ? verifiedBadgeHtml("مؤلف موثّق") : ""}
              ${vip ? `<span class="badge badge-vip"><i data-lucide="crown" style="width:12px;height:12px;"></i><span>مشترك مميز</span></span>` : ""}
            </h1>
            <small class="text-muted ${user ? "ltr-text" : ""}" style="display:inline-flex;align-items:center;gap:5px;margin-top:2px;">
              <i data-lucide="${user ? "mail" : "shield-check"}" style="width:13px;height:13px;color:var(--brand-500);"></i>
              <span>${user ? escapeHtml(user.email) : "سجّل دخولك بحساب موثّق لإتمام الشراء وحفظ طلباتك ومفضلتك"}</span>
            </small>
          </div>
        </div>

        <div class="account-profile-actions">
          ${feature("store.subscriptions") ? `
            <button type="button" id="btn-hub-upgrade" class="btn ${vip ? "btn-ghost" : "btn-primary"} btn-sm">
              <i data-lucide="crown"></i>
              <span>${vip ? "إدارة اشتراكك" : "باقات الاشتراك"}</span>
            </button>
          ` : ""}
          ${vip ? `<button type="button" id="btn-hub-cancel-renew" class="btn btn-ghost btn-sm" ${Store.subscription?.cancelAtPeriodEnd ? "disabled" : ""}>
              <i data-lucide="calendar-x"></i><span>${Store.subscription?.cancelAtPeriodEnd ? "سيُلغى عند نهاية الفترة" : "إلغاء التجديد التلقائي"}</span>
            </button>` : ""}
          ${user ? `
            <button type="button" id="btn-hub-logout" class="btn btn-ghost btn-sm">
              <i data-lucide="log-out"></i>
              <span>خروج</span>
            </button>
          ` : `
            <button type="button" id="btn-hub-login" class="btn btn-primary">
              <i data-lucide="log-in"></i>
              <span>دخول عبر Google</span>
            </button>
          `}
        </div>
      </div>
    </section>

    ${user && !profileRegion().country ? `<section class="glass-card section-card" style="margin-bottom:14px;">
      <h3 class="section-title"><i data-lucide="map-pin"></i><span>أكمل منطقتك لتصلك طلباتك بلا تأخير</span></h3>
      <p class="form-hint">نحتاج بلدك ومحافظتك ومدينتك الحقيقية لحساب الشحن وتوصيل الكتب الورقية إليك، ولا نطلب ما لا يلزم. يمكنك تعديلها متى شئت من الإعدادات.</p>
      <div class="form-group full-span"><label class="form-label" for="profile-zone"><span>منطقتك *</span></label>${zoneSearchHtml("profile-zone", profileRegion())}</div>
    </section>` : ""}
    <nav class="account-quick-grid" aria-label="ملخص حسابك">
      <button type="button" data-hub-tab="cart"><i data-lucide="shopping-bag"></i><strong data-hub-quick-cart class="tabular-nums">${cartCount}</strong><span>في السلة</span></button>
      <button type="button" data-hub-tab="orders"><i data-lucide="receipt"></i><strong data-hub-quick-orders class="tabular-nums">${hubState.orders.length}</strong><span>طلباتي</span></button>
      <button type="button" data-hub-tab="favorites"><i data-lucide="heart"></i><strong data-hub-quick-favs class="tabular-nums">${Store.favorites?.size || 0}</strong><span>المفضلة</span></button>
      <button type="button" id="btn-account-subscription"><i data-lucide="crown"></i><strong>${vip ? "مميز" : "اشترك"}</strong><span>${vip ? (subRemainingDays() !== null ? `باقي لك ${subRemainingDays()} يوم${Store.subscription?.expiresAt ? ` • حتى ${formatDateArabic(Store.subscription.expiresAt)}` : ""}` : "اشتراكك نشط") : "باقات SAAD"}</span></button>
    </nav>
    <!-- تبويبات الحساب الأفقية -->
    <div class="pills-strip" role="tablist" aria-label="أقسام الحساب">
      <button type="button" class="pill-btn ${hubState.tab === "cart" ? "active" : ""}" data-hub-tab="cart" role="tab" aria-selected="${hubState.tab === "cart"}">
        <i data-lucide="shopping-bag"></i>
        <span>السلة (<span id="hub-cart-tab-count" class="tabular-nums">${cartCount}</span>)</span>
      </button>
      <button type="button" class="pill-btn ${hubState.tab === "orders" ? "active" : ""}" data-hub-tab="orders" role="tab" aria-selected="${hubState.tab === "orders"}">
        <i data-lucide="receipt"></i>
        <span>طلباتي (<span id="hub-orders-tab-count" class="tabular-nums">${hubState.orders.length}</span>)</span>
      </button>
      <button type="button" class="pill-btn ${hubState.tab === "favorites" ? "active" : ""}" data-hub-tab="favorites" role="tab">
        <i data-lucide="heart"></i>
        <span>المفضلة</span>
      </button>
      <button type="button" class="pill-btn ${hubState.tab === "addresses" ? "active" : ""}" data-hub-tab="addresses" role="tab" aria-selected="${hubState.tab === "addresses"}">
        <i data-lucide="map-pin"></i>
        <span>عناويني</span>
      </button>
      ${Store.linkedAuthor ? `
        <button type="button" class="pill-btn ${hubState.tab === "author" ? "active" : ""}" data-hub-tab="author" role="tab">
          <i data-lucide="feather"></i>
          <span>لوحة المؤلف</span>
        </button>
      ` : ""}
      <button type="button" class="pill-btn ${hubState.tab === "support" ? "active" : ""}" data-hub-tab="support" role="tab">
        <i data-lucide="life-buoy"></i>
        <span>الدعم</span>
      </button>
      <button type="button" class="pill-btn ${hubState.tab === "settings" ? "active" : ""}" data-hub-tab="settings" role="tab">
        <i data-lucide="settings"></i>
        <span>الإعدادات</span>
      </button>
    </div>

    <div id="hub-content">
      ${hubState.tab === "cart" ? renderCartTab() : ""}
      ${hubState.tab === "orders" ? renderOrdersTab() : ""}
      ${hubState.tab === "favorites" ? renderFavoritesTab() : ""}
      ${hubState.tab === "addresses" ? renderAddressesTab() : ""}
      ${hubState.tab === "author" && Store.linkedAuthor ? renderAuthorPanelTab() : ""}
      ${hubState.tab === "support" ? renderSupportTab() : ""}
      ${hubState.tab === "settings" ? renderSettingsTab() : ""}
    </div>
  `;

  container.querySelectorAll("[data-hub-tab]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const nextTab = btn.getAttribute("data-hub-tab");
      if (nextTab === hubState.tab || btn.dataset.busy === "1") return;
      hubState.tab = nextTab;
      if ((hubState.tab === "support" && Store.user) || (hubState.tab === "author" && Store.linkedAuthor) || (hubState.tab === "addresses" && Store.user)) {
        btn.dataset.busy = "1";
        btn.setAttribute("aria-busy", "true");
        const contentHost = container.querySelector("#hub-content");
        if (contentHost) contentHost.innerHTML = `<div class="empty-state" style="padding:28px 16px;"><span class="btn-spinner" aria-hidden="true"></span><p>جارٍ التحميل...</p></div>`;
        try {
          if (hubState.tab === "support" && Store.user) await loadTickets();
          if (hubState.tab === "addresses" && Store.user) await loadAddresses();
          if (hubState.tab === "author" && Store.linkedAuthor) await loadMySnippets();
        } catch (_) {
          showToast("تعذر تحميل بيانات هذا القسم حالياً.", "danger");
        } finally {
          delete btn.dataset.busy;
          btn.removeAttribute("aria-busy");
        }
      }
      renderHubContentOnly(container, ctx);
    });
  });

  container.querySelector("#btn-hub-upgrade")?.addEventListener("click", () => ctx.navigate("subscriptions"));
  container.querySelector("#btn-hub-cancel-renew")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    if (Store.subscription?.cancelAtPeriodEnd) return;
    const ok = await confirmAction({
      title: "إلغاء التجديد التلقائي",
      message: "هل أنت متأكد من إلغاء التجديد التلقائي؟ سيبقى اشتراكك فعالاً حتى نهاية فترته الحالية.",
      confirmText: "نعم، إلغاء التجديد",
      cancelText: "تراجع",
      danger: true
    });
    if (!ok) return;
    runButtonAction(btn, async () => {
      try {
        await cancelAutoRenewViaBridge();
        if (Store.subscription) Store.subscription.cancelAtPeriodEnd = true;
        showToast("وصل طلب إلغاء التجديد؛ يبقى اشتراكك فعالاً حتى نهاية فترته.", "success");
        return true;
      } catch (err) {
        showToast(err?.message || "تعذر إرسال الطلب.", "danger");
        return false;
      }
    }, { loadingText: "جارٍ الإلغاء...", doneText: "تم الطلب" });
  });
  container.querySelector("#btn-account-subscription")?.addEventListener("click", () => ctx.navigate("subscriptions"));

  const loginBtn = container.querySelector("#btn-hub-login");
  loginBtn?.addEventListener("click", () =>
    runButtonAction(
      loginBtn,
      async () => {
        try {
          await loginWithGoogle();
          showToast("أهلاً بك! تم تسجيل الدخول بنجاح.", "success");
          return true;
        } catch (err) {
          showToast(err?.message || "تعذر الدخول حالياً.", "danger");
          return false;
        }
      },
      { loadingText: "جاري الدخول...", doneText: "تم الدخول", restoreAfter: false }
    )
  );

  const logoutBtn = container.querySelector("#btn-hub-logout");
  logoutBtn?.addEventListener("click", async () => {
    const ok = await confirmAction({
      title: "تسجيل الخروج",
      message: "هل أنت متأكد من تسجيل الخروج من حسابك؟",
      confirmText: "نعم، خروج",
      icon: "log-out"
    });
    if (!ok) return;

    runButtonAction(
      logoutBtn,
      async () => {
        hubState.manualCoupon = null;
        hubState.addresses = [];
        hubState.addressesUid = null;
        hubState.shippingSelection = {};
        hubState.shippingQuote = null;
        try {
          localStorage.removeItem("safaqat_shipping_selection");
          localStorage.removeItem("safaqat_recent_searches");
        } catch (_) {}
        clearPendingPaymentSession();
        resetAssistantSessionState();
        await logoutUser();
        showToast("تم تسجيل الخروج.", "info");
        return true;
      },
      { loadingText: "جاري الخروج...", doneText: "تم", burst: false, restoreAfter: false }
    );
  });

  bindZoneSearch(container, "profile-zone", async (sel) => {
    if (!sel.country) return;
    await saveProfileRegion(sel); showToast("حُفظت منطقتك في حسابك وستُستخدم افتراضياً لطلباتك.", "success"); renderHub(container, ctx);
  });
  if (hubState.tab === "cart") bindCartEvents(container, ctx);
  if (hubState.tab === "orders") bindOrdersEvents(container, ctx);
  if (hubState.tab === "favorites") bindFavoritesEvents(container, ctx);
  if (hubState.tab === "addresses") bindAddressesEvents(container, ctx);
  if (hubState.tab === "author" && Store.linkedAuthor) bindAuthorEvents(container, ctx);
  if (hubState.tab === "support") bindSupportEvents(container, ctx);
  if (hubState.tab === "settings") bindSettingsEvents(container, ctx);

  refreshIcons(container);
}

/* ============================================================================
 * 1. السلة الاحترافية + الكوبون التلقائي/اليدوي + إتمام الطلب
 * ========================================================================== */


function renderCartIdentity() {
  const user = Store.user; if (!user) return "";
  const vip = isVipSubscriber();
  return `<section class="cart-identity glass-card"><span class="vip-avatar-wrap cart-avatar-wrap">${(Store.userProfile?.avatarUrl||Store.userProfile?.photoURL||user.photoURL||user.providerData?.find(p=>p?.photoURL)?.photoURL) ? `<img src="${escapeHtml(safeUrl(Store.userProfile?.avatarUrl||Store.userProfile?.photoURL||user.photoURL||user.providerData?.find(p=>p?.photoURL)?.photoURL))}" referrerpolicy="no-referrer" onerror="this.remove()" alt="" />` : `<span class="cart-avatar-fallback"><i data-lucide="user-round"></i></span>`}${vip ? `<span class="vip-ring"></span><span class="vip-crown" aria-hidden="true"><svg viewBox="0 0 32 24" width="30" height="22" aria-hidden="true"><defs><linearGradient id="vipPlatCart" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#dfe6ee"/><stop offset=".75" stop-color="#aeb9c6"/><stop offset="1" stop-color="#eef2f6"/></linearGradient></defs><path d="M4 20h24M5 20L3.5 8.5 10 13l6-8.5L22 13l6.5-4.5L27 20z" fill="url(#vipPlatCart)" stroke="#7d8898" stroke-width="1.1" stroke-linejoin="round"/><circle cx="16" cy="14.5" r="2.1" fill="#C4324B" stroke="#A3243A" stroke-width=".6"/><circle cx="8.6" cy="16.6" r="1.1" fill="#cfd8e2"/><circle cx="23.4" cy="16.6" r="1.1" fill="#cfd8e2"/></svg></span>` : ""}</span><div><strong>${escapeHtml(user.displayName || "صديق صفقات")}</strong><small>${vip ? "مشترك مميز — هالتك الفضية نشطة" : "حسابك الموثّق جاهز لإتمام الطلب"}</small></div>${vip ? `<span class="badge badge-vip"><i data-lucide="crown"></i><span>VIP</span></span>` : ""}</section>`;
}


/* تجميع الباكج في السلة: كتب الباكج الواحد تظهر بطاقة مجمعة واحدة
 * (لا منتجات منفصلة ظاهرياً)، مع بقاء كل كتاب بسعره وكمّيته داخلها. */
function groupCartItems(cart) {
  const groups = [];
  const byBundle = new Map();
  for (const it of cart) {
    if (it.bundleId) {
      if (!byBundle.has(it.bundleId)) {
        const g = { bundleId: it.bundleId, bundleTitle: it.bundleTitle || "باكج مجمع", items: [] };
        byBundle.set(it.bundleId, g);
        groups.push(g);
      }
      byBundle.get(it.bundleId).items.push(it);
    } else {
      groups.push({ bundleId: "", items: [it] });
    }
  }
  return groups;
}

function renderCartItemRow(it, currency, compact = false) {
  const lineTotal = Number(it.unitPrice || 0) * Number(it.qty || 1);
  const imgSize = compact ? "width:42px;height:60px;" : "width:54px;height:78px;";
  return `
    <div class="cart-item-row ${compact ? "is-compact" : ""}" data-cart-row="${escapeHtml(it.cartKey)}">
      ${it.image
        ? `<img src="${escapeHtml(safeUrl(it.image))}" class="cart-item-thumb" style="${imgSize}" alt="" loading="lazy" decoding="async" />`
        : `<div class="cart-item-thumb cart-item-thumb-fallback" style="${imgSize}"><i data-lucide="book"></i></div>`
      }
      <div class="cart-item-info">
        <strong class="cart-item-title">${escapeHtml(it.title)}</strong>
        <div class="cart-item-prices">
          <span class="price-tag">${formatCurrency(it.unitPrice, currency)}</span>
          ${Number(it.qty || 1) > 1 ? `<small class="text-muted tabular-nums">المجموع: ${formatCurrency(lineTotal, currency)}</small>` : ""}
        </div>
      </div>
      <div class="cart-item-controls">
        <button type="button" class="icon-only-btn" data-qty-d="-1" data-ck="${escapeHtml(it.cartKey)}" aria-label="إنقاص الكمية">
          <i data-lucide="minus"></i>
        </button>
        <strong class="tabular-nums cart-qty-val">${safeCount(it.qty) || 1}</strong>
        <button type="button" class="icon-only-btn" data-qty-d="1" data-ck="${escapeHtml(it.cartKey)}" aria-label="زيادة الكمية">
          <i data-lucide="plus"></i>
        </button>
        <button type="button" class="icon-only-btn cart-item-remove" data-rm-ck="${escapeHtml(it.cartKey)}" aria-label="حذف من السلة" title="حذف">
          <i data-lucide="trash-2"></i>
        </button>
      </div>
    </div>
  `;
}

function renderCartGroups(currency) {
  return groupCartItems(Store.cart).map((g) => {
    if (!g.bundleId || g.items.length < 2) return renderCartItemRow(g.items[0], currency);
    const total = g.items.reduce((sum, it) => sum + Number(it.unitPrice || 0) * Number(it.qty || 1), 0);
    return `
      <div class="cart-bundle-group">
        <div class="cart-bundle-head">
          <span class="cart-bundle-icon"><i data-lucide="package"></i></span>
          <div style="flex:1;min-width:0;">
            <strong style="display:block;font-size:.95rem;">باكج مجمع (${g.items.length} كتب)</strong>
            <small class="text-muted">كل كتاب بسعره، من غير خصم</small>
          </div>
          <strong class="tabular-nums cart-bundle-total">${formatCurrency(total, currency)}</strong>
          <button type="button" class="icon-only-btn cart-item-remove" data-rm-bundle="${escapeHtml(g.bundleId)}" aria-label="حذف الباكج كاملاً" title="حذف الباكج كاملاً">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
        ${g.items.map((it) => renderCartItemRow(it, currency, true)).join("")}
      </div>
    `;
  }).join("");
}

function renderCartTab() {
  const currency = Store.settings.currency || "ج.م";
  if (Store.cart.length === 0) {
    return `${renderCartIdentity()}
      <section class="glass-card empty-state">
        <i data-lucide="shopping-bag" class="icon-float"></i>
        <h3>سلتك فارغة حالياً</h3>
        <p style="margin:6px 0 16px;">تصفح أحدث الروايات والكتب والباكجات وأضف ما يعجبك هنا.</p>
        <button type="button" class="btn btn-library" id="btn-empty-go-cat">
          <i data-lucide="book-open"></i>
          <span>لفّ في المكتبة</span>
        </button>
      </section>
    `;
  }

  const effectiveCoupon = getEffectiveCartCoupon();
  const calc = calculateCartTotals(effectiveCoupon);
  const isAuto = Boolean(!hubState.manualCoupon && effectiveCoupon && calc.discount > 0);

  return `${renderCartIdentity()}
    <div class="two-col-grid">
      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
        <div class="section-header" style="margin-bottom:4px;">
          <h2 class="section-title">
            <i data-lucide="shopping-bag"></i>
            <span>محتويات السلة (${groupCartItems(Store.cart).length})</span>
          </h2>
          <button type="button" class="btn btn-danger btn-sm" id="btn-clear-cart">
            <i data-lucide="trash-2"></i>
            <span>تفريغ السلة</span>
          </button>
        </div>

        ${renderCartGroups(currency)}
      </section>

      <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;">
        <h2 class="section-title">
          <i data-lucide="receipt"></i>
          <span>ملخص الحساب والخصم</span>
        </h2>

        ${isAuto ? `
          <div style="padding:11px 13px;border-radius:var(--radius-md);background:var(--success-soft);color:var(--success);font-size:0.85rem;display:flex;align-items:center;gap:8px;">
            <i data-lucide="sparkles" class="icon-sparkle" style="width:17px;height:17px;flex-shrink:0;"></i>
            <span>${escapeHtml(effectiveCoupon.autoMessage || `تم تفعيل خصم تلقائي بقيمة ${formatCurrency(calc.discount, currency)} على طلبك.`)}</span>
          </div>
        ` : ""}

        <div class="form-group">
          <label class="form-label" for="cart-cp-inp">
            <i data-lucide="ticket-percent"></i>
            <span>كوبون خصم (كوبون واحد لكل طلب)</span>
          </label>
          <div class="input-action-row">
            <input type="text" id="cart-cp-inp" class="form-control ltr-text" placeholder="اكتب رمز الكوبون..." />
            <button type="button" id="btn-cart-cp-go" class="btn btn-dark">
              <i data-lucide="check"></i>
              <span>تطبيق</span>
            </button>
          </div>
          ${hubState.manualCoupon ? `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:var(--radius-sm);background:var(--success-soft);color:var(--success);font-size:0.83rem;">
              <span style="display:inline-flex;align-items:center;gap:5px;">
                <i data-lucide="check-circle-2" style="width:15px;height:15px;"></i>
                <span>مفعّل: <strong>${escapeHtml(hubState.manualCoupon.code)}</strong></span>
              </span>
              <button type="button" class="link-btn" id="btn-rm-cp" style="color:var(--danger);">إزالة</button>
            </div>
          ` : ""}
        </div>

        <div class="cart-summary-box" id="cart-shipping-summary">
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span class="text-muted">المجموع الفرعي</span>
            <strong class="tabular-nums">${formatCurrency(calc.subtotal, currency)}</strong>
          </div>
          ${calc.discount > 0 ? `
            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;color:var(--success);">
              <span>التوفير (${escapeHtml(effectiveCoupon?.code || "خصم")})</span>
              <strong class="tabular-nums">- ${formatCurrency(calc.discount, currency)}</strong>
            </div>
          ` : ""}
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span class="text-muted" id="cart-shipping-label">الشحن${hubState.shippingSelection?.country ? ` (${escapeHtml([hubState.shippingSelection.country, hubState.shippingSelection.region, hubState.shippingSelection.city].filter(Boolean).join(" — "))})` : ""}</span>
            <strong class="tabular-nums" id="cart-shipping-value" style="text-align:end;max-width:100%;overflow-wrap:break-word;">${hubState.shippingQuote?.available
              ? formatCurrency(hubState.shippingQuote.price, currency)
              : hubState.shippingQuote ? "يُؤكَّد لاحقاً"
              : "يُحسب باختيار الدولة والمحافظة والمدينة عند إتمام الطلب"}</strong>
          </div>
          <small class="text-muted ${hubState.shippingQuote?.available && etaText(hubState.shippingQuote.etaDaysMin, hubState.shippingQuote.etaDaysMax) ? "" : "hidden"}" id="cart-shipping-eta">${escapeHtml(hubState.shippingQuote?.available ? etaText(hubState.shippingQuote.etaDaysMin, hubState.shippingQuote.etaDaysMax) : "")}</small>
          <small class="${hubState.shippingQuote && !hubState.shippingQuote.available ? "" : "hidden"}" id="cart-shipping-err" style="color:var(--danger);">${escapeHtml(hubState.shippingQuote && !hubState.shippingQuote.available ? hubState.shippingQuote.message : "")}</small>
          <div class="cart-total-row">
            <strong id="cart-total-label">${hubState.shippingQuote?.available ? "الإجمالي النهائي" : "الإجمالي قبل الشحن النهائي"}</strong>
            <strong class="text-brand tabular-nums" id="cart-total-value">${formatCurrency(calc.total, currency)}</strong>
          </div>
        </div>

        <button type="button" id="btn-open-checkout" class="btn btn-primary btn-lg btn-block">
          <i data-lucide="file-check-2"></i>
          <span>إكمال الطلب وإصدار الفاتورة</span>
          <i data-lucide="arrow-left"></i>
        </button>
      </section>
    </div>
  `;
}

function bindCartEvents(container, ctx) {
  container.querySelector("#btn-empty-go-cat")?.addEventListener("click", () => ctx.navigate("catalog"));

  container.querySelectorAll("[data-qty-d]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (btn.dataset.busy === "1") return;
      btn.dataset.busy = "1";
      btn.disabled = true;
      const ck = btn.getAttribute("data-ck");
      const delta = Number(btn.getAttribute("data-qty-d"));
      try {
        const res = await updateCartQty(ck, delta);
        if (res?.busy) return;
        if (res?.capped) showToast("وصلت لأقصى كمية متاحة في المخزون.", "warning", 2400);
        renderHubContentOnly(container, ctx);
      } finally {
        if (btn.isConnected) {
          btn.disabled = false;
          delete btn.dataset.busy;
        }
      }
    });
  });

  container.querySelectorAll("[data-rm-ck]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ck = btn.getAttribute("data-rm-ck");
      const target = Store.cart.find((c) => c.cartKey === ck);
      const ok = await confirmAction({
        title: "إزالة منتج من السلة",
        message: `هل أنت متأكد من إزالة «${target?.title || "هذا المنتج"}» من السلة؟`,
        confirmText: "نعم، إزالة",
        danger: true
      });
      if (!ok) return;

      runButtonAction(
        btn,
        async () => {
          await removeFromCart(ck);
          showToast("تمت إزالة المنتج من السلة.", "info", 2200);
          renderHubContentOnly(container, ctx);
          return true;
        },
        { iconOnly: true, burst: false, restoreAfter: false }
      );
    });
  });


  container.querySelectorAll("[data-rm-bundle]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const bid = btn.getAttribute("data-rm-bundle");
      const items = Store.cart.filter((c) => c.bundleId === bid);
      if (!items.length) return;
      const ok = await confirmAction({
        title: "إزالة الباكج كاملاً",
        message: `هل أنت متأكد من إزالة الباكج المجمع (${items.length} كتب) من السلة؟`,
        confirmText: "نعم، إزالة الباكج",
        danger: true
      });
      if (!ok) return;
      runButtonAction(
        btn,
        async () => {
          for (const it of items) await removeFromCart(it.cartKey);
          showToast("تمت إزالة الباكج كاملاً من السلة.", "info", 2200);
          renderHubContentOnly(container, ctx);
          return true;
        },
        { iconOnly: true, burst: false, restoreAfter: false }
      );
    });
  });

  const clearBtn = container.querySelector("#btn-clear-cart");
  clearBtn?.addEventListener("click", async () => {
    const ok = await confirmAction({
      title: "تفريغ السلة بالكامل",
      message: "هل أنت متأكد من حذف جميع المنتجات الموجودة في السلة؟",
      confirmText: "نعم، فرّغ السلة",
      danger: true
    });
    if (!ok) return;

    runButtonAction(
      clearBtn,
      async () => {
        hubState.manualCoupon = null;
        await clearCart();
        showToast("تم تفريغ السلة.", "info", 2200);
        renderHubContentOnly(container, ctx);
        return true;
      },
      { loadingText: "جاري التفريغ...", doneText: "تم", burst: false, restoreAfter: false }
    );
  });

  container.querySelector("#btn-rm-cp")?.addEventListener("click", () => {
    hubState.manualCoupon = null;
    showToast("تمت إزالة الكوبون.", "info", 2200);
    renderHubContentOnly(container, ctx);
  });

  const cpBtn = container.querySelector("#btn-cart-cp-go");
  const cpInput = container.querySelector("#cart-cp-inp");

  const applyCartCoupon = () =>
    runButtonAction(
      cpBtn,
      async () => {
        const raw = cpInput.value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
        if (!raw) {
          showToast("اكتب رمز الكوبون الأول.", "warning");
          return false;
        }

        const candidate = await previewCouponViaBridge(raw).catch(() => null);
        if (!candidate) {
          showToast("رمز الكوبون غير صحيح.", "danger");
          return false;
        }
        const windowError = couponWindowError(candidate, Date.now(), Store.settings.currencyCode);
        if (windowError) {
          showToast(windowError, "danger");
          return false;
        }
        if (candidate.scope === "packages") {
          showToast("هذا الكوبون مخصص لباقات الاشتراك وليس للكتب.", "warning");
          return false;
        }

        const test = calculateCartTotals(candidate);
        if (test.minNotMet) {
          showToast(
            `الحد الأدنى للكوبون ${formatCurrency(candidate.minOrder, Store.settings.currency)}.`,
            "warning"
          );
          return false;
        }
        if (test.noMatchingBook) {
          showToast("الكوبون لا يسري على أي كتاب في سلتك (تحقق من الكتب/الفئات/الفروع المشمولة).", "warning");
          return false;
        }

        const current = getEffectiveCartCoupon();
        if (current && current.code !== candidate.code) {
          const curCalc = calculateCartTotals(current);
          const currency = Store.settings.currency || "ج.م";
          openModal({
            title: "اختر الكوبون الأنسب لك",
            icon: "ticket-percent",
            bodyHtml: `
              <p class="text-muted">يمكن استخدام كوبون واحد فقط في الطلب، قارن واختر الأفضل لك:</p>
              <div class="two-col-grid">
                <div class="glass-card section-card">
                  <span class="badge badge-neutral">الكوبون الحالي</span>
                  <h3 class="ltr-text" style="margin:6px 0;">${escapeHtml(current.code)}</h3>
                  <p>قيمة التوفير: <strong class="text-brand tabular-nums">${formatCurrency(curCalc.discount, currency)}</strong></p>
                  <button type="button" class="btn btn-ghost btn-block" id="btn-keep-cp" style="margin-top:10px;">
                    <i data-lucide="check"></i><span>الإبقاء عليه</span>
                  </button>
                </div>
                <div class="glass-card section-card" style="border-color:var(--brand-500);">
                  <span class="badge badge-brand">الكوبون الجديد</span>
                  <h3 class="ltr-text" style="margin:6px 0;">${escapeHtml(candidate.code)}</h3>
                  <p>قيمة التوفير: <strong class="text-brand tabular-nums">${formatCurrency(test.discount, currency)}</strong></p>
                  <button type="button" class="btn btn-primary btn-block" id="btn-pick-new-cp" style="margin-top:10px;">
                    <i data-lucide="sparkles"></i><span>اعتماد الجديد</span>
                  </button>
                </div>
              </div>
            `
          });
          document.getElementById("btn-keep-cp").onclick = closeModal;
          document.getElementById("btn-pick-new-cp").onclick = () => {
            hubState.manualCoupon = candidate;
            closeModal();
            showToast(`تم تطبيق كوبون ${candidate.code}.`, "success");
            renderHubContentOnly(container, ctx);
          };
          return true;
        }

        hubState.manualCoupon = candidate;
        showToast(`تم تطبيق خصم ${candidate.code} بنجاح.`, "success");
        setTimeout(() => renderHubContentOnly(container, ctx), 350);
        return true;
      },
      { loadingText: "جاري التحقق...", doneText: "تم", burst: true }
    );

  cpBtn?.addEventListener("click", applyCartCoupon);
  cpInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyCartCoupon();
    }
  });

  container.querySelector("#btn-open-checkout")?.addEventListener("click", () => {
    // الشراء بحساب فقط (قرار الإدارة 2026-12-16): لا شراء كضيف، وبريد موثّق للتحقق أن الشخص حقيقي.
    if (!Store.user) {
      return ctx.promptLogin("سجّل دخولك بحسابك عشان نطلع لك الفاتورة وتتابع توصيل طلبك لحظة بلحظة.");
    }
    if (Store.user.emailVerified === false) {
      return showToast("وثّق بريدك الإلكتروني أولاً لإتمام الشراء، ثم حاول مجدداً.", "warning");
    }
    openCheckoutModal(container, ctx);
  });
}

/**
 * نافذة إتمام الطلب: تحديد GPS تلقائي أو لصق رابط موقع + حفظ تلقائي للمسودة + تأكيد وحماية من التكرار
 */
function openCheckoutModal(container, ctx) {
  const checkoutIdempotencyKey =
    (crypto?.randomUUID ? crypto.randomUUID() : `chk-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const effectiveCoupon = getEffectiveCartCoupon();
  const calc = calculateCartTotals(effectiveCoupon);
  const currency = Store.settings.currency || "ج.م";
  const onlineOn = feature("payments.online");
  const draftKey = "checkout_order";
  let gps = { lat: null, lng: null };

  openModal({
    title: "بيانات التوصيل وإصدار الفاتورة",
    icon: "map-pin",
    bodyHtml: `
      <div id="chk-form-root" class="form-grid">
        <div class="form-group full-span" id="chk-saved-addresses"></div>
        <div class="form-group full-span">
          <label class="form-label" for="chk-name">
            <i data-lucide="user-round"></i>
            <span>الاسم الكامل للمستلم *</span>
          </label>
          <input type="text" id="chk-name" class="form-control" value="${escapeHtml(Store.user?.displayName || "")}" />
        </div>

        <div class="form-group full-span">
          <label class="form-label" for="chk-phone">
            <i data-lucide="phone"></i>
            <span>رقم الجوال / واتساب *</span>
          </label>
          <input type="tel" id="chk-phone" class="form-control ltr-text" placeholder="9665XXXXXXXX" />
        </div>

        <div class="form-group full-span">
          <label class="form-label" for="chk-zone"><i data-lucide="map-pin"></i><span>منطقة التوصيل *</span></label>
          ${zoneSearchHtml("chk-zone", hubState.shippingSelection?.country ? hubState.shippingSelection : profileRegion())}
          <small class="form-hint">ابحث بمدينتك أو محافظتك واختر أدق منطقة؛ هذا عنوان هذا الطلب ويمكن تغييره دون تغيير منطقة حسابك.</small>
        </div>
        <div class="form-group full-span" id="chk-shipping-box" style="padding:12px 13px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);line-height:1.8;">
          <span class="text-muted">اختر الدولة والمحافظة والمدينة لحساب الشحن ومدة التوصيل من إعدادات الدار.</span>
        </div>

        <div class="form-group full-span">
          <label class="form-label" for="chk-address">
            <i data-lucide="home"></i>
            <span>العنوان التفصيلي (الحي، الشارع، أقرب معلم) *</span>
          </label>
          <textarea id="chk-address" class="form-control" placeholder="المدينة، الحي، الشارع، وأقرب معلم..."></textarea>
        </div>

        <div class="form-group full-span">
          <label class="form-label" for="chk-maps-link">
            <i data-lucide="map-pin"></i>
            <span>موقع التوصيل على الخريطة (اختياري)</span>
          </label>
          <div class="input-action-row is-wrap">
            <input type="url" id="chk-maps-link" class="form-control ltr-text" placeholder="الصق رابط الموقع هنا أو اضغط تحديد تلقائي..." />
            <button type="button" id="btn-auto-gps" class="btn btn-ghost">
              <i data-lucide="locate-fixed"></i>
              <span>تحديد موقعي</span>
            </button>
          </div>
          <small id="chk-gps-st" class="text-muted"></small>
        </div>

        <label class="form-group full-span" style="display:flex;gap:8px;align-items:center;cursor:pointer;">
          <input type="checkbox" id="chk-save-address" />
          <span>احفظ بيانات التوصيل هذه كعنوان جديد في حسابي لطلباتي القادمة</span>
        </label>

        ${onlineOn ? `
        <div class="form-group full-span">
          <label class="form-label">
            <i data-lucide="wallet"></i>
            <span>طريقة الدفع</span>
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <label class="pill-btn active" data-pay-cod-label style="cursor:pointer;">
              <input type="radio" name="chk-pay-mode" value="cod" checked style="display:none;" />
              <i data-lucide="banknote"></i>
              <span>الدفع عند الاستلام</span>
            </label>
            ${onlinePaymentChoiceHtml({ onlineOn, inputName: "chk-pay-mode" })}
          </div>
          <small class="text-muted">الدفع الإلكتروني يتم على صفحة PayPal الآمنة بعد اعتماد الطلب، ولن تُدخل بيانات بطاقتك هنا.</small>
        </div>` : ""}

        <div class="form-group full-span" style="padding:13px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;">
          <span style="display:inline-flex;align-items:center;gap:6px;">
            <i data-lucide="wallet" style="width:16px;height:16px;color:var(--brand-500);"></i>
            <span id="chk-total-label">الإجمالي عند الاستلام:</span>
          </span>
          <strong class="text-brand tabular-nums" id="chk-total-value" style="font-size:1.15rem;">${formatCurrency(calc.total, currency)}</strong>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-chk-c">
        <i data-lucide="x"></i><span>إلغاء</span>
      </button>
      <button type="button" class="btn btn-primary" id="btn-chk-go">
        <i data-lucide="check-circle"></i><span>اعتماد وإصدار الفاتورة</span>
      </button>
    `
  });

  bindFormDraft(draftKey, document.getElementById("chk-form-root"));

  /* اختيار منطقة الشحن واقتباسها خادمياً؛ الإجمالي يتحرك مع الاقتباس فقط */
  const shipEls = {
    box: document.getElementById("chk-shipping-box"),
    total: document.getElementById("chk-total-value")
  };
  let checkoutSel = hubState.shippingSelection?.country ? hubState.shippingSelection : profileRegion();
  const currentSelection = () => checkoutSel || {};
  const paintShipping = async () => {
    const sel = currentSelection();
    saveShippingSelection(sel);
    const base = calculateCartTotals(effectiveCoupon);
    if (!sel.country && !sel.region && !sel.city) {
      hubState.shippingQuote = null;
      shipEls.box.innerHTML = `<span class="text-muted">ابحث عن منطقتك في أي مكان بالعالم واخترها أو اكتبها؛ إن كان سعر شحنها مضبوطاً ظهر هنا، وإلا أتمم طلبك ويُؤكَّد السعر معك.</span>`;
      shipEls.total.textContent = formatCurrency(base.total, currency);
      return;
    }
    shipEls.box.innerHTML = `<span class="text-muted">جاري حساب الشحن لمنطقتك…</span>`;
    const quote = await refreshShippingQuote(Store.cart);
    if (!document.getElementById("chk-shipping-box")) return;
    if (quote?.available) {
      const eta = etaText(quote.etaDaysMin, quote.etaDaysMax);
      shipEls.box.innerHTML = `<strong>الشحن إلى ${escapeHtml([sel.country, sel.region, sel.city].filter(Boolean).join(" — "))}:
        ${quote.free ? "مجاني" : formatCurrency(quote.price, currency)}</strong>
        ${eta ? `<br /><span class="text-muted">${escapeHtml(eta)} (تقديرية من إعدادات الدار)</span>` : ""}`;
      shipEls.total.textContent = formatCurrency(calculateCartTotals(effectiveCoupon).total, currency);
    } else {
      shipEls.box.innerHTML = `<span style="font-weight:700;">${escapeHtml(quote?.message || "يمكنك إتمام الطلب؛ سعر الشحن يُؤكَّد معك من الدار قبل الشحن.")}</span>`;
      shipEls.total.textContent = formatCurrency(base.total, currency);
    }
  };
  (async () => {
    await refreshShippingConfig(container, ctx, { force: !hubState.shippingConfig });
    if (!checkoutSel.country && profileRegion().country) checkoutSel = profileRegion();
    bindZoneSearch(document, "chk-zone", async (sel) => { checkoutSel = sel; hubState.shippingQuote = null; await paintShipping(); });
    await paintShipping();
  })();

  /* عناوين محفوظة: اختيار بضغطة يعبّئ النموذج والمنطقة وسعر الشحن؛
   * الافتراضي يُعبَّأ تلقائياً إن كان النموذج فارغاً، والتعديل اليدوي بعده
   * لا يغيّر العنوان المحفوظ. */
  let selectedSavedAddressId = "";
  const paintSavedPicker = () => {
    const host = document.getElementById("chk-saved-addresses");
    if (!host) return;
    const list = hubState.addresses || [];
    if (!list.length) { host.innerHTML = ""; return; }
    host.innerHTML = `
      <label class="form-label"><i data-lucide="map-pin"></i><span>عناوينك المحفوظة</span></label>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;">
        ${list.map((a) => `
          <button type="button" data-chk-addr="${escapeHtml(a.id)}" aria-pressed="${selectedSavedAddressId === a.id}"
            style="text-align:right;padding:12px;border-radius:var(--radius-md);cursor:pointer;background:var(--bg-paper);color:inherit;border:${selectedSavedAddressId === a.id ? "2px solid var(--brand-500)" : "1px solid var(--glass-border)"};">
            <span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <strong>${escapeHtml(addressTitle(a))}</strong>
              ${a.isDefault === true ? `<span class="badge badge-brand">الافتراضي</span>` : ""}
              ${selectedSavedAddressId === a.id ? `<span class="badge badge-success">مختار</span>` : ""}
            </span>
            <span style="display:block;font-size:0.88rem;line-height:1.7;margin-top:4px;">${escapeHtml(a.recipientName || "")} • <span class="ltr-text">${escapeHtml(a.phone || "")}</span><br />${escapeHtml(addressFullLine(a))}</span>
          </button>`).join("")}
        <button type="button" data-chk-addr="" aria-pressed="${selectedSavedAddressId === ""}"
          style="text-align:right;padding:12px;border-radius:var(--radius-md);cursor:pointer;background:var(--bg-paper);color:inherit;border:${selectedSavedAddressId === "" ? "2px solid var(--brand-500)" : "1px dashed var(--glass-border)"};">
          <strong>عنوان جديد</strong>
          <span style="display:block;font-size:0.88rem;line-height:1.7;margin-top:4px;">اكتب بيانات توصيل مختلفة لهذا الطلب فقط، أو احفظها في حسابك بالخيار أسفل النموذج.</span>
        </button>
      </div>`;
    refreshIcons(host);
    host.querySelectorAll("[data-chk-addr]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-chk-addr");
        if (btn.dataset.busy === "1") return;
        btn.dataset.busy = "1";
        btn.setAttribute("aria-busy", "true");
        try {
          if (!id) {
            selectedSavedAddressId = "";
            paintSavedPicker();
            showToast("اكتب عنواناً جديداً لهذا الطلب.", "info");
            return;
          }
          const addr = (hubState.addresses || []).find((a) => a.id === id);
          if (!addr) return showToast("تعذر العثور على هذا العنوان.", "warning");
          applySavedAddress(addr);
          showToast(`طُبّق عنوان «${addressTitle(addr)}» على هذا الطلب.`, "success");
        } finally {
          delete btn.dataset.busy;
          btn.removeAttribute("aria-busy");
        }
      });
    });
  };
  const applySavedAddress = (addr) => {
    const fill = addressToCheckout(addr);
    selectedSavedAddressId = addr.id;
    document.getElementById("chk-name").value = fill.name;
    document.getElementById("chk-phone").value = fill.phone;
    document.getElementById("chk-address").value = fill.detail;
    document.getElementById("chk-maps-link").value = fill.mapsUrl;
    gps = { lat: fill.lat ?? null, lng: fill.lng ?? null };
    checkoutSel = fill.selection;
    hubState.shippingQuote = null;
    const zoneInput = document.getElementById("chk-zone");
    if (zoneInput) zoneInput.value = [fill.selection.country, fill.selection.region, fill.selection.city].filter(Boolean).join(" — ");
    paintSavedPicker();
    paintShipping();
  };
  loadAddresses().then(() => {
    if (!document.getElementById("chk-saved-addresses")) return;
    paintSavedPicker();
    const def = defaultAddress(hubState.addresses || []);
    const formEmpty = !document.getElementById("chk-phone")?.value.trim() &&
      !document.getElementById("chk-address")?.value.trim();
    if (def && formEmpty) applySavedAddress(def);
  }).catch(() => {
    const host = document.getElementById("chk-saved-addresses");
    if (host) host.innerHTML = `<small class="form-hint">تعذر تحميل عناوينك المحفوظة؛ أكمل بيانات التوصيل يدوياً.</small>`;
  });

  // اختيار طريقة الدفع (يظهر فقط والمفتاح مفعّل؛ عند الاستلام هو الافتراضي دائماً)
  const payOnlineSelected = () =>
    onlineOn && document.querySelector('input[name="chk-pay-mode"]:checked')?.value === "online";
  if (onlineOn) {
    const codLbl = document.querySelector("[data-pay-cod-label]");
    const onlineLbl = document.querySelector("[data-pay-online-label]");
    const paintPayChoice = () => {
      const online = payOnlineSelected();
      codLbl?.classList.toggle("active", !online);
      onlineLbl?.classList.toggle("active", online);
      const totalLbl = document.getElementById("chk-total-label");
      if (totalLbl) totalLbl.textContent = online ? "الإجمالي للدفع الإلكتروني:" : "الإجمالي عند الاستلام:";
    };
    document.querySelectorAll('input[name="chk-pay-mode"]').forEach((r) =>
      r.addEventListener("change", paintPayChoice));
    paintPayChoice();
  }

  const gpsBtn = document.getElementById("btn-auto-gps");
  gpsBtn.onclick = () => {
    const st = document.getElementById("chk-gps-st");
    runButtonAction(gpsBtn, async () => {
      st.textContent = "جاري التقاط موقعك الحالي... اسمح بإذن الموقع إن طلبه الجهاز.";
      try {
        const loc = await detectCurrentLocation();
        gps = { lat: loc.lat, lng: loc.lng };
        document.getElementById("chk-maps-link").value = loc.mapsUrl;
        st.innerHTML = `<span style="color:var(--success);font-weight:700;">تم تحديد موقعك: <span class="ltr-text">${loc.lat}, ${loc.lng}</span>${loc.accuracy ? ` (دقة تقريبية ${loc.accuracy}م)` : ""}</span>`;
        return true;
      } catch (err) { st.textContent = err.message; return false; }
    }, { loadingText: "جاري التحديد...", doneText: "تم التحديد", doneIcon: "map-pin", burst: true });
  };

  document.getElementById("btn-chk-c").onclick = closeModal;
  const submitBtn = document.getElementById("btn-chk-go");
  submitBtn.onclick = async () => {
    if (!Store.user || Store.user.emailVerified === false) {
      return showToast("الشراء بحساب موثّق فقط. سجّل دخولك ووثّق بريدك ثم حاول مجدداً.", "warning");
    }
    const name = document.getElementById("chk-name").value.trim();
    const phone = document.getElementById("chk-phone").value.trim();
    const address = document.getElementById("chk-address").value.trim();
    const mapsRaw = document.getElementById("chk-maps-link").value.trim();
    const mapsUrl = safeUrl(mapsRaw);

    if (!isValidGuestContact(name, phone) || !address) {
      return showToast("يرجى إكمال الاسم ورقم الجوال الصحيح والعنوان التفصيلي.", "warning");
    }
    const shipSel = currentSelection();
    if (!shipSel.country && !shipSel.region && !shipSel.city) {
      return showToast("اكتب منطقتك أو اخترها من أي مكان بالعالم قبل اعتماد الطلب.", "warning");
    }
    saveShippingSelection(shipSel);
    const quoteBtnHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.setAttribute("aria-busy", "true");
    submitBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>جارٍ حساب الشحن...</span>`;
    let quote;
    try {
      quote = await refreshShippingQuote(Store.cart);
    } finally {
      submitBtn.disabled = false;
      submitBtn.removeAttribute("aria-busy");
      submitBtn.innerHTML = quoteBtnHtml;
      refreshIcons(submitBtn);
    }
    // أمر أحمد: المناطق للسعر فقط؛ غياب السعر لا يمنع الطلب أبداً،
    // يُؤكَّد سعر الشحن مع العميل من الدار قبل الشحن.
    if (mapsRaw && !mapsUrl) {
      return showToast("رابط الموقع لازم يكون رابط https صحيح، أو سيبه فاضي.", "warning");
    }

    // تحقق أخير لحظة الإصدار: سعر موجب وكمية بالمخزون المعروف حالياً من الكتالوج
    const stockById = {};
    for (const b of Store.books || []) {
      if (b.paperStock !== undefined && b.paperStock !== null) stockById[b.id] = b.paperStock;
    }
    const validated = validateCheckoutCart(Store.cart, stockById);
    if (!validated.ok) return showToast(validated.error, "warning");
    const freshCalc = calculateCartTotals(effectiveCoupon, validated.items);
    if (!(freshCalc.total > 0) && !(freshCalc.discount > 0 && freshCalc.total === 0)) {
      return showToast("إجمالي الطلب غير صالح، راجع سلتك وحاول مجدداً.", "warning");
    }

    const payOnline = payOnlineSelected();
    if (payOnline && !canPayOnline({ onlineOn, user: Store.user, total: freshCalc.total })) {
      return showToast("الدفع الإلكتروني بحساب وبريد موثّق ولإجمالي موجب فقط؛ اختر الدفع عند الاستلام أو راجع طلبك.", "warning");
    }

    const ok = await confirmAction({
      title: "تأكيد اعتماد الطلب",
      message: `هل أنت متأكد من إصدار الفاتورة بقيمة ${formatCurrency(freshCalc.total, currency)}${quote?.available ? ` شاملاً شحن ${formatCurrency(quote.price, currency)} إلى ${[shipSel.country, shipSel.region, shipSel.city].join(" — ")}` : " والشحن يُحسم من إعداد الدار عند الاعتماد"}${payOnline ? " والدفع إلكترونياً عبر PayPal" : " والدفع عند الاستلام"}؟`,
      confirmText: "نعم، اعتمد الطلب",
      icon: "file-check-2"
    });
    if (!ok) return;

    runButtonAction(
      submitBtn,
      async () => {
        try {
          // إنشاء خادمي عبر الجسر: معرّفات وكميات وكوبون وبيانات توصيل فقط؛
          // الأسعار والخصم والشحن والإجمالي والفاتورة من الجسر وحده.
          const created = await createBookOrderViaBridge({
            items: validated.items,
            couponCode: effectiveCoupon?.code || "",
            customer: { name, phone, address: [shipSel.country, shipSel.region, shipSel.city, address].join(" — "),
              country: shipSel.country, region: shipSel.region, city: shipSel.city },
            shipping: shipSel,
            mapsUrl,
            paymentMode: payOnline ? "paypal" : "whatsapp_cod",
            idempotencyKey: checkoutIdempotencyKey
          });
          const payload = {
            orderNumber: created.orderNumber,
            isGuest: false,
            userId: Store.user.uid,
            userEmail: Store.user.email,
            customer: { name, phone, address: [shipSel.country, shipSel.region, shipSel.city, address].join(" — "),
              country: shipSel.country, region: shipSel.region, city: shipSel.city },
            status: payOnline ? "pending_payment" : "pending_whatsapp",
            paymentMode: payOnline ? "paypal_online" : "whatsapp_cod",
            items: created.items || validated.items,
            subtotal: created.subtotal,
            discount: created.discount,
            shipping: created.shipping ?? quote?.price ?? 0,
            shippingStatus: created.shippingStatus || (quote?.available ? "zone_priced" : "price_to_confirm"),
            shippingPriced: created.shippingPriced ?? Boolean(quote?.available),
            shippingZone: created.shippingZone || quote?.zone || shipSel,
            shippingEtaDaysMin: created.shippingEtaDaysMin ?? quote?.etaDaysMin ?? null,
            shippingEtaDaysMax: created.shippingEtaDaysMax ?? quote?.etaDaysMax ?? null,
            couponCode: created.couponCode || "",
            total: created.total,
            location: { address, mapsUrl, ...gps },
            createdAt: new Date(),
            updatedAt: new Date()
          };
          // حفظ العنوان في الحساب إن اختار العميل ذلك؛ فشله لا يلغي طلباً أُنشئ
          if (document.getElementById("chk-save-address")?.checked) {
            try {
              await saveAddressRecord({
                recipientName: name, phone,
                country: shipSel.country, region: shipSel.region, city: shipSel.city, zoneId: shipSel.zoneId || "",
                detail: address, mapsUrl, lat: gps.lat, lng: gps.lng,
                isDefault: (hubState.addresses || []).length === 0
              });
              showToast("حُفظ العنوان في حسابك لطلباتك القادمة.", "success");
            } catch (_) {
              showToast("حُفظ طلبك، وتعذر حفظ العنوان في حسابك؛ أضفه من «عناويني».", "warning");
            }
          }
          // الجسر أصدر الفاتورة وأرسلها لبريد العميل عند الإنشاء (غير
          // الإلكتروني؛ الإلكتروني بعد التقاط الدفع). نعرض نتيجتها بصدق.
          let invoiceEmailResult = null;
          if (!payOnline) {
            const { normalizeInvoiceEmailResult } = await import("../core/invoice-email.js");
            invoiceEmailResult = created.invoice
              ? normalizeInvoiceEmailResult(created.invoice, true, 200)
              : await requestInvoiceEmail("order", created.orderId)
                .catch(() => ({ ok: false, failed: true, deliveryStatus: "failed" }));
          }
          clearFormDraft(draftKey);
          hubState.manualCoupon = null;
          await clearCart();
          if (payOnline) {
            // الجسر ينشئ طلب PayPal من إجمالي الطلب الخادمي؛ المتصفح يحوّل فقط
            try {
              const session = await createOnlinePaymentSession("order", created.orderId);
              window.location.assign(session.approvalUrl);
              return true;
            } catch (payErr) {
              hubState.tab = "orders";
              closeModal();
              renderHub(container, ctx);
              showToast(payErr?.message || "حُفظ طلبك بانتظار الدفع؛ أكمل الدفع الإلكتروني من «طلباتي».", "danger");
              return true;
            }
          }
          hubState.tab = "orders";
          closeModal();
          renderHub(container, ctx);
          openOrderInvoiceModal({ id: created.orderId, ...payload }, invoiceEmailResult);
          return true;
        } catch (err) {
          showToast(err?.message || "تعذر حفظ الطلب حالياً.", "danger");
          return false;
        }
      },
      { loadingText: "جاري إصدار الفاتورة...", doneText: "تم الإصدار", restoreAfter: false }
    );
  };
}

function buildWhatsAppLink(order) {
  const digits = normalizeWhatsAppNumber(Store.settings.salesWhatsapp || "");
  if (!digits) return "";
  const currency = orderCurrencySymbol(order, Store.settings.currency || "ج.م");
  const text = buildOrderWhatsAppText(order, {
    siteName: Store.labels.siteName,
    email: Store.user?.email || "",
    mapsUrl: safeUrl(order.location?.mapsUrl),
    money: (n) => formatCurrency(n, currency)
  });
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function openOrderInvoiceModal(order, invoiceEmailResult = null) {
  const code = String(order.orderNumber || order.id.slice(0, 12)).replace(/^#/, "");
  const waUrl = buildWhatsAppLink(order);
  const currency = orderCurrencySymbol(order, Store.settings.currency || "ج.م");

  openModal({
    title: `فاتورتك ${code}`,
    icon: "check-circle-2",
    bodyHtml: `
      <div style="text-align:center;padding:6px 0;">
        <div style="width:56px;height:56px;border-radius:18px;background:var(--success-soft);color:var(--success);display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">
          <i data-lucide="check-circle-2" style="width:28px;height:28px;"></i>
        </div>
        <p style="font-weight:700;font-size:1.05rem;">تم تأكيد طلبك وإصدار فاتورتك بنجاح</p>
        <p class="text-muted" style="margin-top:6px;font-size:0.9rem;line-height:1.8;">${escapeHtml(invoiceEmailOutcomeText(invoiceEmailResult, "طلبك", "طلباتي"))}</p>
        ${waUrl ? `<p class="text-muted" style="margin-top:6px;font-size:0.9rem;line-height:1.8;">ولتسريع مراجعة طلبك وتجهيزه، يسعدنا أن تؤكّد الطلب عبر واتساب الدار؛ ستجد بيانات طلبك وفاتورتك جاهزة في الرسالة، ويكفي أن تضغط زر الإرسال.</p>` : ""}
        <div class="tabular-nums" style="font-size:1.4rem;font-weight:800;color:var(--brand-600);margin:12px 0;">
          ${formatCurrency(order.total || 0, currency)}
        </div>
        <p class="text-muted" style="font-size:0.9rem;line-height:1.8;">
          الشحن: <strong class="tabular-nums">${formatCurrency(Number(order.shipping) || 0, currency)}</strong>
          ${order.shippingZone ? ` إلى ${escapeHtml([order.shippingZone.country, order.shippingZone.region, order.shippingZone.city].filter(Boolean).join(" — "))}` : ""}
          ${etaText(order.shippingEtaDaysMin, order.shippingEtaDaysMax) ? `<br />${escapeHtml(etaText(order.shippingEtaDaysMin, order.shippingEtaDaysMax))}` : ""}
        </p>
      </div>


      ${waUrl ? `
        <a href="${escapeHtml(safeUrl(waUrl))}" target="_blank" rel="noopener" id="btn-wa-send-order" class="btn btn-success btn-lg btn-block">
          <i data-lucide="message-circle"></i>
          <span>تأكيد الطلب عبر واتساب لتسريع التجهيز</span>
        </a>
      ` : ""}

      <button type="button" id="btn-ord-pdf-now" class="btn btn-ghost btn-block">
        <i data-lucide="printer"></i>
        <span>حفظ الفاتورة الرسمية PDF</span>
      </button>
    `
  });


  document.getElementById("btn-wa-send-order")?.addEventListener("click", () => {
    if (!Store.user) return;
    markOrderWhatsappSentViaBridge(order.id).catch(() => {});
  });

  const pdfBtn = document.getElementById("btn-ord-pdf-now");
  pdfBtn?.addEventListener("click", () => {
    runButtonAction(
      pdfBtn,
      async () => {
        printInvoiceDocument(buildClientOrderPdfHtml(order));
        return true;
      },
      { loadingText: "جاري التجهيز...", doneText: "جاهزة للطباعة", doneDuration: 700, burst: false }
    );
  });
}

/* ============================================================================
 * 1ب. عناوين الشحن المحفوظة سحابياً: users/{uid}/addresses (خاصة بالحساب)
 * عدة عناوين: إضافة/تعديل/حذف بتأكيد/تعيين افتراضي — الافتراضي واحد دائماً
 * بدفعة ذرية، وحذف الافتراضي يرقّي أقدم الباقي في الدفعة نفسها.
 * ========================================================================== */

function addressesCol() {
  return collection(db, "users", Store.user.uid, "addresses");
}

async function loadAddresses(force = false) {
  if (!Store.user?.uid) {
    hubState.addresses = [];
    hubState.addressesUid = null;
    return [];
  }
  if (!force && hubState.addressesUid === Store.user.uid) return hubState.addresses;
  const snap = await getDocs(addressesCol());
  hubState.addresses = sortAddresses(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  hubState.addressesUid = Store.user.uid;
  return hubState.addresses;
}

async function saveAddressRecord(input, existingId = null) {
  const list = await loadAddresses(true);
  const data = normalizeAddress(input);
  if (!existingId && !canAddAddress(list)) {
    throw new Error(`وصلت الحد الأقصى (${MAX_ADDRESSES} عنواناً). احذف عنواناً قبل إضافة جديد.`);
  }
  if (!existingId && list.length === 0) data.isDefault = true;
  const batch = writeBatch(db);
  let id = existingId;
  if (existingId) {
    batch.update(doc(addressesCol(), existingId), { ...data, updatedAt: serverTimestamp() });
    // إلغاء افتراضية العنوان الافتراضي لا يترك الحساب بلا افتراضي
    if (!data.isDefault && list.find((a) => a.id === existingId)?.isDefault === true) {
      const rest = sortAddresses(list.filter((a) => a.id !== existingId));
      if (rest[0]) batch.update(doc(addressesCol(), rest[0].id), { isDefault: true, updatedAt: serverTimestamp() });
      else batch.update(doc(addressesCol(), existingId), { isDefault: true, updatedAt: serverTimestamp() });
    }
  } else {
    const ref = doc(addressesCol());
    id = ref.id;
    batch.set(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  if (data.isDefault) {
    for (const otherId of planDefaultChange(list, id)) {
      batch.update(doc(addressesCol(), otherId), { isDefault: false, updatedAt: serverTimestamp() });
    }
  }
  await batch.commit();
  await loadAddresses(true);
  return id;
}

async function setDefaultAddressRecord(id) {
  const list = await loadAddresses(true);
  const batch = writeBatch(db);
  batch.update(doc(addressesCol(), id), { isDefault: true, updatedAt: serverTimestamp() });
  for (const otherId of planDefaultChange(list, id)) {
    batch.update(doc(addressesCol(), otherId), { isDefault: false, updatedAt: serverTimestamp() });
  }
  await batch.commit();
  await loadAddresses(true);
}

async function deleteAddressRecord(id) {
  const list = await loadAddresses(true);
  const { promoteId } = planDelete(list, id);
  const batch = writeBatch(db);
  batch.delete(doc(addressesCol(), id));
  if (promoteId) {
    batch.update(doc(addressesCol(), promoteId), { isDefault: true, updatedAt: serverTimestamp() });
  }
  await batch.commit();
  await loadAddresses(true);
}

function addressCardHtml(a) {
  const maps = safeMapsUrl(a.mapsUrl);
  return `
    <article class="glass-card section-card" data-addr-card="${escapeHtml(a.id)}"
      style="padding:14px;display:flex;flex-direction:column;gap:6px;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <i data-lucide="map-pin" style="width:17px;height:17px;color:var(--brand-600);flex-shrink:0;"></i>
        <strong style="font-size:1rem;">${escapeHtml(addressTitle(a))}</strong>
        ${a.isDefault === true ? `<span class="badge badge-brand"><i data-lucide="star" style="width:12px;height:12px;"></i><span>الافتراضي</span></span>` : ""}
      </div>
      <div style="font-size:0.92rem;line-height:1.8;">
        <div>${escapeHtml(a.recipientName || "—")} • <span class="ltr-text">${escapeHtml(a.phone || "—")}</span></div>
        <div>${escapeHtml(addressFullLine(a) || "—")}</div>
        ${a.notes ? `<div class="text-muted">${escapeHtml(a.notes)}</div>` : ""}
        ${maps ? `<a href="${escapeHtml(maps)}" target="_blank" rel="noopener" style="font-weight:700;color:var(--brand-600);">فتح الموقع على الخريطة</a>` : ""}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
        ${a.isDefault === true ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-addr-default="${escapeHtml(a.id)}" aria-label="تعيين «${escapeHtml(addressTitle(a))}» عنواناً افتراضياً"><i data-lucide="star"></i><span>تعيين افتراضي</span></button>`}
        <button type="button" class="btn btn-ghost btn-sm" data-addr-edit="${escapeHtml(a.id)}" aria-label="تعديل عنوان «${escapeHtml(addressTitle(a))}»"><i data-lucide="pencil"></i><span>تعديل</span></button>
        <button type="button" class="btn btn-ghost btn-sm" data-addr-delete="${escapeHtml(a.id)}" aria-label="حذف عنوان «${escapeHtml(addressTitle(a))}»" style="color:var(--danger,#B42318);"><i data-lucide="trash-2"></i><span>حذف</span></button>
      </div>
    </article>`;
}

function renderAddressesTab() {
  if (!Store.user) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="map-pin"></i>
        <h3>عناوينك المحفوظة</h3>
        <p>سجّل دخولك لحفظ عناوين شحنك في حسابك واختيارها بسرعة عند كل طلب.</p>
        <button type="button" class="btn btn-primary" id="btn-addr-login">
          <i data-lucide="log-in"></i><span>تسجيل الدخول</span>
        </button>
      </section>`;
  }
  const list = hubState.addresses || [];
  const atMax = !canAddAddress(list);
  return `
    <section aria-label="عناوين الشحن المحفوظة">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h2 class="section-title" style="margin:0;"><i data-lucide="map-pin"></i><span>عناوين الشحن المحفوظة</span></h2>
          <p class="form-hint" style="margin:4px 0 0;">محفوظة سحابياً في حسابك وحده، وتظهر لك في المتجر وتطبيق SAAD. الافتراضي يُعبَّأ تلقائياً عند الطلب.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-addr-add" ${atMax ? "disabled" : ""}>
          <i data-lucide="plus"></i><span>إضافة عنوان</span>
        </button>
      </div>
      ${atMax ? `<p class="form-hint" style="margin-bottom:10px;">وصلت الحد الأقصى (${MAX_ADDRESSES} عنواناً)؛ احذف عنواناً قبل إضافة جديد.</p>` : ""}
      ${list.length === 0 ? `
        <section class="glass-card empty-state">
          <i data-lucide="home"></i>
          <h3>لا عناوين محفوظة بعد</h3>
          <p>أضف عنوان منزلك أو عملك مرة واحدة، واختره بضغطة عند كل طلب.</p>
        </section>` : `
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;">
          ${list.map((a) => addressCardHtml(a)).join("")}
        </div>`}
    </section>`;
}

function bindAddressesEvents(container, ctx) {
  container.querySelector("#btn-addr-login")?.addEventListener("click", () =>
    ctx.promptLogin("سجّل دخولك لحفظ عناوين شحنك في حسابك."));
  container.querySelector("#btn-addr-add")?.addEventListener("click", (e) => {
    const btn = e.currentTarget;
    runButtonAction(btn, async () => { openAddressModal(container, ctx, null); return true; },
      { loadingText: "جارٍ الفتح...", doneText: "تم", burst: false });
  });
  container.querySelectorAll("[data-addr-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const addr = (hubState.addresses || []).find((a) => a.id === btn.getAttribute("data-addr-edit"));
      if (!addr) return showToast("تعذر العثور على هذا العنوان، حدّث الصفحة.", "warning");
      runButtonAction(btn, async () => { openAddressModal(container, ctx, addr); return true; },
        { loadingText: "جارٍ الفتح...", doneText: "تم", burst: false });
    });
  });
  container.querySelectorAll("[data-addr-default]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-addr-default");
      runButtonAction(btn, async () => {
        try {
          await setDefaultAddressRecord(id);
          showToast("أصبح هذا عنوانك الافتراضي للطلبات.", "success");
          renderHubContentOnly(container, ctx);
          return true;
        } catch (err) {
          showToast(err?.message || "تعذر تعيين العنوان الافتراضي.", "danger");
          return false;
        }
      }, { loadingText: "جارٍ التعيين...", doneText: "تم", burst: false });
    });
  });
  container.querySelectorAll("[data-addr-delete]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-addr-delete");
      const addr = (hubState.addresses || []).find((a) => a.id === id);
      const ok = await confirmAction({
        title: "حذف العنوان",
        message: `هل أنت متأكد من حذف عنوان «${addressTitle(addr || {})}» نهائياً من حسابك؟${addr?.isDefault ? " وهو الافتراضي حالياً، وسيصبح أقدم عنوان باقٍ هو الافتراضي." : ""}`,
        confirmText: "نعم، احذف",
        cancelText: "تراجع",
        danger: true,
        icon: "trash-2"
      });
      if (!ok) return;
      runButtonAction(btn, async () => {
        try {
          await deleteAddressRecord(id);
          showToast("حُذف العنوان من حسابك.", "success");
          renderHubContentOnly(container, ctx);
          return true;
        } catch (err) {
          showToast(err?.message || "تعذر حذف العنوان.", "danger");
          return false;
        }
      }, { loadingText: "جارٍ الحذف...", doneText: "حُذف", burst: false });
    });
  });
}

function openAddressModal(container, ctx, existing = null) {
  const isEdit = Boolean(existing?.id);
  let sel = existing
    ? { country: existing.country || "", region: existing.region || "", city: existing.city || "", zoneId: existing.zoneId || "" }
    : (profileRegion().country ? profileRegion() : {});
  const firstAddress = !isEdit && (hubState.addresses || []).length === 0;
  openModal({
    title: isEdit ? "تعديل العنوان المحفوظ" : "إضافة عنوان شحن",
    icon: "map-pin",
    bodyHtml: `
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label" for="addr-label"><i data-lucide="tag"></i><span>اسم العنوان (المنزل، العمل...)</span></label>
          <input type="text" id="addr-label" class="form-control" maxlength="40" placeholder="المنزل" value="${escapeHtml(existing?.label || "")}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="addr-name"><i data-lucide="user-round"></i><span>اسم المستلم *</span></label>
          <input type="text" id="addr-name" class="form-control" value="${escapeHtml(existing?.recipientName || Store.user?.displayName || "")}" />
        </div>
        <div class="form-group full-span">
          <label class="form-label" for="addr-phone"><i data-lucide="phone"></i><span>رقم الجوال / واتساب *</span></label>
          <input type="tel" id="addr-phone" class="form-control ltr-text" placeholder="9665XXXXXXXX" value="${escapeHtml(existing?.phone || "")}" />
        </div>
        <div class="form-group full-span">
          <label class="form-label" for="addr-zone"><i data-lucide="map-pin"></i><span>منطقة التوصيل *</span></label>
          ${zoneSearchHtml("addr-zone", sel)}
          <small class="form-hint">ابحث بمدينتك أو محافظتك في أي مكان بالعالم؛ مناطق الشحن للسعر فقط ولا تمنع الطلب.</small>
        </div>
        <div class="form-group full-span">
          <label class="form-label" for="addr-detail"><i data-lucide="home"></i><span>العنوان التفصيلي (الحي، الشارع، أقرب معلم) *</span></label>
          <textarea id="addr-detail" class="form-control" placeholder="الحي، الشارع، رقم المبنى، وأقرب معلم...">${escapeHtml(existing?.detail || "")}</textarea>
        </div>
        <div class="form-group full-span">
          <label class="form-label" for="addr-maps"><i data-lucide="locate-fixed"></i><span>موقع التوصيل على الخريطة (اختياري)</span></label>
          <div class="input-action-row is-wrap">
            <input type="url" id="addr-maps" class="form-control ltr-text" placeholder="الصق رابط الموقع أو اضغط تحديد موقعي..." value="${escapeHtml(existing?.mapsUrl || "")}" />
            <button type="button" id="btn-addr-gps" class="btn btn-ghost"><i data-lucide="locate-fixed"></i><span>تحديد موقعي الحالي</span></button>
          </div>
          <small id="addr-gps-st" class="text-muted">${existing?.lat != null && existing?.lng != null ? `الإحداثيات المحفوظة: <span class="ltr-text">${existing.lat}, ${existing.lng}</span>` : "بضغطة واحدة نلتقط إحداثياتك الحالية ونضيف رابط الخريطة."}</small>
        </div>
        <div class="form-group full-span">
          <label class="form-label" for="addr-notes"><i data-lucide="notebook-pen"></i><span>ملاحظات للمندوب (اختياري)</span></label>
          <input type="text" id="addr-notes" class="form-control" maxlength="300" placeholder="الاتصال قبل الوصول..." value="${escapeHtml(existing?.notes || "")}" />
        </div>
        <label class="form-group full-span" style="display:flex;gap:8px;align-items:center;cursor:pointer;">
          <input type="checkbox" id="addr-default" ${existing?.isDefault || firstAddress ? "checked" : ""} />
          <span>اجعله عنواني الافتراضي عند الطلب${firstAddress ? " (أول عنوان يُحفظ افتراضياً تلقائياً)" : ""}</span>
        </label>
      </div>`,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-addr-cancel"><i data-lucide="x"></i><span>إلغاء</span></button>
      <button type="button" class="btn btn-primary" id="btn-addr-save"><i data-lucide="check"></i><span>${isEdit ? "حفظ التعديل" : "حفظ العنوان"}</span></button>`
  });
  refreshShippingConfig(container, ctx).then(() => {
    bindZoneSearch(document, "addr-zone", async (picked) => { sel = picked; });
  }).catch(() => bindZoneSearch(document, "addr-zone", async (picked) => { sel = picked; }));
  document.getElementById("btn-addr-cancel").onclick = closeModal;
  let addrCoords = { lat: existing?.lat ?? null, lng: existing?.lng ?? null };
  const addrGpsBtn = document.getElementById("btn-addr-gps");
  addrGpsBtn.onclick = () => {
    const st = document.getElementById("addr-gps-st");
    runButtonAction(addrGpsBtn, async () => {
      st.textContent = "جاري التقاط موقعك الحالي... اسمح بإذن الموقع إن طلبه الجهاز.";
      try {
        const loc = await detectCurrentLocation();
        addrCoords = { lat: loc.lat, lng: loc.lng };
        document.getElementById("addr-maps").value = loc.mapsUrl;
        st.innerHTML = `<span style="color:var(--success);font-weight:700;">تم تحديد موقعك: <span class="ltr-text">${loc.lat}, ${loc.lng}</span>${loc.accuracy ? ` (دقة تقريبية ${loc.accuracy}م)` : ""}</span>`;
        return true;
      } catch (err) { st.textContent = err.message; return false; }
    }, { loadingText: "جاري التحديد...", doneText: "تم التحديد", doneIcon: "map-pin", burst: true });
  };
  const saveBtn = document.getElementById("btn-addr-save");
  saveBtn.onclick = () => {
    const input = {
      label: document.getElementById("addr-label").value,
      recipientName: document.getElementById("addr-name").value,
      phone: document.getElementById("addr-phone").value,
      country: sel.country || "", region: sel.region || "", city: sel.city || "", zoneId: sel.zoneId || "",
      detail: document.getElementById("addr-detail").value,
      mapsUrl: document.getElementById("addr-maps").value, lat: addrCoords.lat, lng: addrCoords.lng,
      notes: document.getElementById("addr-notes").value,
      isDefault: document.getElementById("addr-default").checked
    };
    const errors = validateAddress(input);
    if (errors.length) return showToast(errors[0], "warning");
    runButtonAction(saveBtn, async () => {
      try {
        await saveAddressRecord(input, existing?.id || null);
        closeModal();
        showToast(isEdit ? "حُفظ تعديل العنوان في حسابك." : "حُفظ العنوان في حسابك.", "success");
        if (hubState.tab === "addresses") renderHubContentOnly(container, ctx);
        return true;
      } catch (err) {
        showToast(err?.message || "تعذر حفظ العنوان حالياً.", "danger");
        return false;
      }
    }, { loadingText: "جارٍ الحفظ...", doneText: "تم الحفظ", burst: false });
  };
}

/* ============================================================================
 * 2. طلباتي: شريط التتبع اللحظي المتصل + كافة تفاصيل الطلب منظمة للعميل
 * ========================================================================== */

function renderOrdersTab() {
  if (!Store.user) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="lock"></i>
        <p>سجّل دخولك عشان تتابع طلباتك وفواتيرك لحظة بلحظة.</p>
      </section>
    `;
  }
  if (hubState.orders.length === 0) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="receipt"></i>
        <p>لم تقم بأي طلب من المتجر حتى الآن.</p>
      </section>
    `;
  }

  const currency = Store.settings.currency || "ج.م";

  return `
    <div style="display:flex;flex-direction:column;gap:16px;">
      ${hubState.orders.map((ord) => {
        const currency = orderCurrencySymbol(ord, Store.settings.currency || "ج.م");
        const st = ORDER_STATUS_META[ord.status] || {
          label: ord.status || "جديد",
          cls: "badge-neutral",
          icon: "clock",
          idx: 0
        };
        const code = String(ord.orderNumber || ord.id.slice(0, 12)).replace(/^#/, "");
        const waUrl = buildWhatsAppLink(ord);
        const mapsUrl = safeUrl(ord.location?.mapsUrl);
        const payLabel = PAYMENT_MODE_LABELS[ord.paymentMode] || "الدفع عند الاستلام";

        return `
          <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;">
            <!-- رأس بطاقة الطلب -->
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <i data-lucide="receipt" style="width:18px;height:18px;color:var(--brand-500);"></i>
                <strong class="ltr-text" style="font-size:1.06rem;">${escapeHtml(code)}</strong>
                <button
                  type="button"
                  class="icon-only-btn"
                  style="width:28px;height:28px;"
                  data-copy-ord="${escapeHtml(code)}"
                  aria-label="نسخ رقم الفاتورة"
                  title="نسخ رقم الفاتورة"
                >
                  <i data-lucide="copy" style="width:13px;height:13px;"></i>
                </button>
                <span class="text-muted" style="font-size:0.78rem;display:inline-flex;align-items:center;gap:4px;">
                  <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                  <span>${formatDateArabic(ord.createdAt)}</span>
                </span>
              </div>
              <span class="badge ${st.cls}">
                <i data-lucide="${st.icon}"></i>
                <span>${st.label}</span>
              </span>
            </div>

            <!-- شريط تتبع الحالة المتصل (5 مراحل) -->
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

            <!-- تفاصيل المستلم والتوصيل والدفع كاملة ومنظمة بالأيقونات -->
            <div class="detail-meta-grid">
              <div class="detail-meta-item">
                <i data-lucide="user-round"></i>
                <div>
                  <small>اسم المستلم</small>
                  <strong>${escapeHtml(ord.customer?.name || "—")}</strong>
                </div>
              </div>

              <div class="detail-meta-item">
                <i data-lucide="phone"></i>
                <div>
                  <small>رقم التواصل</small>
                  <strong class="ltr-text">${escapeHtml(ord.customer?.phone || "—")}</strong>
                </div>
              </div>

              <div class="detail-meta-item">
                <i data-lucide="credit-card"></i>
                <div>
                  <small>طريقة الدفع</small>
                  <strong>${escapeHtml(payLabel)} — ${escapeHtml(paymentInfoLabel(ord).status)}${paymentInfoLabel(ord).txn ? `<br /><small class="ltr-text">PayPal: ${escapeHtml(paymentInfoLabel(ord).txn)}</small>` : ""}</strong>
                </div>
              </div>

              <div class="detail-meta-item" style="grid-column:1/-1;">
                <i data-lucide="map-pin"></i>
                <div style="flex:1;">
                  <small>عنوان التوصيل</small>
                  <strong>${escapeHtml(ord.location?.address || ord.customer?.address || "—")}</strong>
                  ${mapsUrl ? `
                    <a href="${escapeHtml(safeUrl(mapsUrl))}" target="_blank" rel="noopener" class="link-btn" style="color:var(--brand-600);display:inline-flex;align-items:center;gap:4px;margin-top:4px;font-size:0.8rem;">
                      <i data-lucide="navigation" style="width:13px;height:13px;"></i>
                      <span>عرض موقع التوصيل على خرائط جوجل</span>
                      <i data-lucide="external-link" style="width:12px;height:12px;"></i>
                    </a>
                  ` : ""}
                </div>
              </div>
            </div>

            <!-- جدول تفصيلي لبنود الطلب -->
            <div class="order-lines-list">
              ${(ord.items || []).map((it) => {
                const qty = Number(it.qty || 1);
                const unit = Number(it.unitPrice || 0);
                return `
                  <div class="order-line-row">
                    <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                      ${it.image
                        ? `<img src="${escapeHtml(safeUrl(it.image))}" style="width:36px;height:48px;border-radius:12px;object-fit:cover;flex-shrink:0;" alt="" />`
                        : `<div style="width:36px;height:48px;border-radius:12px;background:var(--bg-paper-alt);color:var(--brand-500);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><i data-lucide="book" style="width:16px;height:16px;"></i></div>`
                      }
                      <div style="min-width:0;">
                        <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(it.title)}</strong>
                        <small class="text-muted tabular-nums">${formatCurrency(unit, currency)} × ${qty}</small>
                      </div>
                    </div>
                    <strong class="tabular-nums" style="flex-shrink:0;">${formatCurrency(unit * qty, currency)}</strong>
                  </div>
                `;
              }).join("")}
            </div>

            <!-- ملخص المبالغ والخصم والشحن -->
            <div class="order-summary-strip">
              <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;">
                <span class="text-muted">المجموع الفرعي: <strong class="tabular-nums" style="color:var(--ink-900);">${formatCurrency(ord.subtotal || ord.total || 0, currency)}</strong></span>
                ${Number(ord.discount || 0) > 0 ? `
                  <span class="text-success" style="display:inline-flex;align-items:center;gap:4px;">
                    <i data-lucide="ticket-percent" style="width:14px;height:14px;"></i>
                    <span>خصم (${escapeHtml(ord.couponCode || "تلقائي")}): <strong class="tabular-nums">- ${formatCurrency(ord.discount, currency)}</strong></span>
                  </span>
                ` : ""}
                <span class="text-muted">الشحن: <strong class="tabular-nums" style="color:var(--ink-900);">${formatCurrency(Number(ord.shipping) || 0, currency)}</strong></span>
              </div>
              <strong class="text-brand tabular-nums" style="font-size:1.08rem;">الإجمالي: ${formatCurrency(ord.total || 0, currency)}</strong>
            </div>

            ${ord.adminNote ? `
              <div class="ticket-reply-box">
                <strong style="display:inline-flex;align-items:center;gap:6px;">
                  <i data-lucide="message-square-reply" style="width:15px;height:15px;"></i>
                  <span>تحديث الإدارة:</span>
                </strong>
                <p style="margin-top:3px;line-height:1.7;">${escapeHtml(ord.adminNote)}</p>
              </div>
            ` : ""}

            <!-- أزرار التحكم بالطلب -->
            <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--glass-border);">
              ${ord.status === "pending_whatsapp" && waUrl ? `
                <a href="${escapeHtml(safeUrl(waUrl))}" target="_blank" rel="noopener" class="btn btn-success btn-sm">
                  <i data-lucide="message-circle"></i>
                  <span>تأكيد الطلب عبر واتساب</span>
                </a>
              ` : ""}
              ${ord.status === "pending_payment" && feature("payments.online") ? `
                <button type="button" class="btn btn-success btn-sm" data-pay-online="${escapeHtml(ord.id)}">
                  <i data-lucide="credit-card"></i>
                  <span>إكمال الدفع الإلكتروني</span>
                </button>
              ` : ""}
              <button type="button" class="btn btn-primary btn-sm" data-pdf-o="${escapeHtml(ord.id)}">
                <i data-lucide="printer"></i>
                <span>فاتورة PDF</span>
              </button>
              <button type="button" class="btn btn-ghost btn-sm" data-reord="${escapeHtml(ord.id)}">
                <i data-lucide="rotate-ccw"></i>
                <span>اطلبه تاني</span>
              </button>
              ${ord.status === "pending_whatsapp" || ord.status === "pending_payment" ? `
                <button type="button" class="btn btn-danger btn-sm" data-cncl="${escapeHtml(ord.id)}">
                  <i data-lucide="x-circle"></i>
                  <span>إلغاء الطلب</span>
                </button>
              ` : ""}
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function bindOrdersEvents(container, ctx) {
  container.querySelectorAll("[data-copy-ord]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const code = btn.getAttribute("data-copy-ord");
      try {
        if (!navigator.clipboard?.writeText) throw new Error("unavailable");
        await navigator.clipboard.writeText(code);
        triggerActionBurst(btn, "#16A34A");
        showToast("تم نسخ رقم الفاتورة.", "success", 2200);
      } catch (_) {
        showToast("تعذر النسخ التلقائي. انسخ رقم الفاتورة يدوياً.", "warning", 3000);
      }
    });
  });

  container.querySelectorAll("[data-pay-online]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!Store.user || Store.user.emailVerified === false || !feature("payments.online")) {
        return showToast("الدفع الإلكتروني بحساب وبريد موثّق فقط.", "warning");
      }
      const ordId = btn.getAttribute("data-pay-online");
      const ord = hubState.orders.find((o) => o.id === ordId);
      const ok = await confirmAction({
        title: "تأكيد الدفع الإلكتروني",
        message: ord?.orderCode
          ? `هل أنت متأكد من المتابعة لإتمام الدفع الإلكتروني للطلب رقم ${ord.orderCode}؟`
          : "هل أنت متأكد من المتابعة لإتمام الدفع الإلكتروني؟",
        confirmText: "نعم، متابعة للدفع",
        cancelText: "تراجع"
      });
      if (!ok) return;
      runButtonAction(
        btn,
        async () => {
          try {
            const session = await createOnlinePaymentSession("order", ordId);
            window.location.assign(session.approvalUrl);
            return true;
          } catch (err) {
            showToast(err?.message || "تعذر بدء الدفع الإلكتروني حالياً.", "danger");
            return false;
          }
        },
        { loadingText: "جاري التحويل للدفع...", doneText: "تم", restoreAfter: false }
      );
    });
  });

  container.querySelectorAll("[data-pdf-o]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ord = hubState.orders.find((o) => o.id === btn.getAttribute("data-pdf-o"));
      if (!ord) return;
      runButtonAction(
        btn,
        async () => {
          printInvoiceDocument(buildClientOrderPdfHtml(ord));
          return true;
        },
        { loadingText: "جاري التجهيز...", doneText: "جاهزة", doneDuration: 700, burst: false }
      );
    });
  });

  container.querySelectorAll("[data-reord]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ord = hubState.orders.find((o) => o.id === btn.getAttribute("data-reord"));
      if (!ord) return;

      const ok = await confirmAction({
        title: "إعادة إضافة منتجات الطلب",
        message: `هل تريد إضافة منتجات الطلب (${ord.items?.length || 0} بنود) إلى السلة مجدداً؟`,
        confirmText: "نعم، أضفها للسلة",
        icon: "rotate-ccw"
      });
      if (!ok) return;

      runButtonAction(
        btn,
        async () => {
          let addedCount = 0;
          for (const it of ord.items || []) {
            const book = Store.books.find((b) => b.id === it.id);
            const res = await addToCart({ ...it, paperStock: book?.paperStock });
            if (res?.added) addedCount++;
          }
          hubState.tab = "cart";
          showToast(
            addedCount > 0 ? "تمت إعادة منتجات الطلب إلى السلة." : "منتجات هذا الطلب غير متاحة للشراء حالياً.",
            addedCount > 0 ? "success" : "warning"
          );
          renderHub(container, ctx);
          return true;
        },
        { loadingText: "جاري الإضافة...", doneText: "تمت الإضافة", restoreAfter: false }
      );
    });
  });

  container.querySelectorAll("[data-cncl]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({
        title: "إلغاء الطلب",
        message: "هل أنت متأكد من إلغاء هذا الطلب نهائياً؟",
        confirmText: "نعم، ألغِ الطلب",
        danger: true
      });
      if (!ok) return;

      const ordId = btn.getAttribute("data-cncl");
      await runButtonAction(
        btn,
        async () => {
          try {
            await cancelOrderViaBridge(ordId);
          } catch (err) {
            showToast(err?.message || "تعذر إلغاء الطلب حالياً؛ حاول مرة أخرى.", "danger");
            return false;
          }
          const ord = hubState.orders.find((o) => o.id === ordId);
          if (ord) ord.status = "cancelled";
          showToast("تم إلغاء الطلب.", "success");
          renderHub(container, ctx);
          return true;
        },
        { loadingText: "جاري الإلغاء...", doneText: "تم الإلغاء", burst: false, restoreAfter: false }
      );
    });
  });
}

/* ============================================================================
 * 3. المفضلة والمتابعات
 * ========================================================================== */

function renderFavoritesTab() {
  if (!Store.user) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="heart"></i>
        <p>سجّل دخولك عشان تحفظ كتبك المفضلة وتتابع المؤلفين.</p>
      </section>
    `;
  }
  const favBooks = Store.books.filter((b) => Store.favorites.has(b.id));
  const followed = Store.authors.filter((a) => Store.followedAuthors.has(a.id));

  return `
    <div style="display:flex;flex-direction:column;gap:20px;">
      <section>
        <h2 class="section-title" style="margin-bottom:10px;">
          <i data-lucide="heart"></i>
          <span>كتبي المفضلة (${favBooks.length})</span>
        </h2>
        ${favBooks.length === 0 ? `
          <div class="glass-card empty-state">
            <i data-lucide="book-heart"></i>
            <p>لم تُضف أي كتب إلى المفضلة بعد.</p>
          </div>
        ` : `<div class="books-grid">${favBooks.map(buildBookCardHtml).join("")}</div>`}
      </section>

      <section>
        <h2 class="section-title" style="margin-bottom:10px;">
          <i data-lucide="feather"></i>
          <span>مؤلفون أتابعهم (${followed.length})</span>
        </h2>
        ${followed.length === 0 ? `
          <div class="glass-card empty-state">
            <i data-lucide="users"></i>
            <p>لا تتابع أي مؤلف حالياً.</p>
          </div>
        ` : `
          <div class="cards-grid">
            ${followed.map((a) => `
              <article class="glass-card section-card" style="display:flex;align-items:center;gap:12px;cursor:pointer;padding:13px;" data-go-au="${escapeHtml(a.id)}">
                <img src="${escapeHtml(authorAvatarSrc(a))}" style="width:48px;height:48px;border-radius:50%;object-fit:cover;flex-shrink:0;" alt="" />
                <div style="min-width:0;flex:1;">
                  <strong style="display:flex;align-items:center;gap:4px;">
                    <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.name)}</span>
                    ${isStrictlyVerifiedAuthor(a) ? verifiedBadgeHtml() : ""}
                  </strong>
                  <small class="text-muted tabular-nums">${safeCount(a.followersCount)} متابع</small>
                </div>
                <i data-lucide="arrow-left" style="width:16px;height:16px;color:var(--text-muted);flex-shrink:0;"></i>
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
 * 4. لوحة المؤلف المرتبط (البنر بأسلوب X + المقتطفات + الأيقونات الأصلية)
 * ========================================================================== */

function renderAuthorPanelTab() {
  const au = Store.linkedAuthor;
  const myBooks = Store.books.filter((b) => b.authorId === au.id);
  const reads = myBooks.reduce((s, b) => s + Number(b.readsCount || 0), 0);
  const socials = au.socialLinks || {};

  return `
    <div style="display:flex;flex-direction:column;gap:16px;">
      <div class="cards-grid">
        <div class="glass-card section-card" style="display:flex;align-items:center;gap:12px;">
          <div style="width:44px;height:44px;border-radius:14px;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;">
            <i data-lucide="book-open"></i>
          </div>
          <div>
            <small class="text-muted">أعمالك المنشورة</small>
            <strong class="tabular-nums" style="display:block;font-size:1.55rem;color:var(--brand-600);">${myBooks.length}</strong>
          </div>
        </div>

        <div class="glass-card section-card" style="display:flex;align-items:center;gap:12px;">
          <div style="width:44px;height:44px;border-radius:14px;background:var(--info-soft);color:var(--info);display:flex;align-items:center;justify-content:center;">
            <i data-lucide="eye"></i>
          </div>
          <div>
            <small class="text-muted">إجمالي القراءات</small>
            <strong class="tabular-nums" style="display:block;font-size:1.55rem;">${reads}</strong>
          </div>
        </div>

        <div class="glass-card section-card" style="display:flex;align-items:center;gap:12px;">
          <div style="width:44px;height:44px;border-radius:14px;background:var(--success-soft);color:var(--success);display:flex;align-items:center;justify-content:center;">
            <i data-lucide="users"></i>
          </div>
          <div>
            <small class="text-muted">المتابعون</small>
            <strong class="tabular-nums" style="display:block;font-size:1.55rem;">${safeCount(au.followersCount)}</strong>
          </div>
        </div>
      </div>

      <!-- نشر مقتطف أو تحديث جديد للقراء -->
      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:10px;">
          <i data-lucide="quote"></i>
          <span>انشر مقتطفاً أو تحديثاً لقرائك</span>
        </h2>
        <textarea id="au-new-snippet" class="form-control" placeholder="شارك قراءك خاطرة أدبية أو موعد إصدارك القادم..."></textarea>
        <div style="margin-top:9px;display:flex;justify-content:flex-end;">
          <button type="button" id="btn-pub-snippet" class="btn btn-primary btn-sm">
            <i data-lucide="send"></i>
            <span>نشر المقتطف</span>
          </button>
        </div>

        ${hubState.mySnippets.length > 0 ? `
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">
            ${hubState.mySnippets.map((sn) => `
              <div style="padding:11px 13px;border-radius:var(--radius-sm);background:var(--bg-paper);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                <div>
                  <p style="font-size:0.89rem;line-height:1.7;">${escapeHtml(sn.text || "")}</p>
                  <small class="text-muted" style="display:inline-flex;align-items:center;gap:5px;margin-top:4px;">
                    <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                    <span>${formatDateArabic(sn.createdAt)}${sn.hiddenByAdmin ? " • (مخفي من الإدارة)" : ""}</span>
                  </small>
                </div>
                <button type="button" class="icon-only-btn" style="color:var(--danger);" data-del-mysnip="${escapeHtml(sn.id)}" aria-label="حذف المقتطف">
                  <i data-lucide="trash-2"></i>
                </button>
              </div>
            `).join("")}
          </div>
        ` : ""}
      </section>

      <!-- تحديث صورة وبنر ونبذة وحسابات المؤلف -->
      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:12px;">
          <i data-lucide="user-cog"></i>
          <span>تعديل صفحتك كمؤلف</span>
        </h2>

        <div class="form-grid">
          <div class="form-group full-span">
            <label class="form-label">
              <i data-lucide="lock"></i>
              <span>الاسم الرسمي (مُقفل من الإدارة)</span>
            </label>
            <input type="text" class="form-control" value="${escapeHtml(au.name)}" readonly />
          </div>

          <div class="form-group">
            <label class="form-label" for="my-au-av">
              <i data-lucide="image"></i>
              <span>تغيير الصورة الشخصية</span>
            </label>
            <input type="file" id="my-au-av" accept="image/*" class="form-control" />
            <small id="my-au-av-st" class="text-muted"></small>
          </div>

          <div class="form-group">
            <label class="form-label" for="my-au-bn">
              <i data-lucide="image-plus"></i>
              <span>تغيير خلفية البنر (أسلوب X)</span>
            </label>
            <input type="file" id="my-au-bn" accept="image/*" class="form-control" />
            <small id="my-au-bn-st" class="text-muted"></small>
          </div>

          <div class="form-group full-span">
            <label class="form-label" for="my-au-bio">
              <i data-lucide="align-right"></i>
              <span>النبذة التعريفية</span>
            </label>
            <textarea id="my-au-bio" class="form-control">${escapeHtml(au.bio || "")}</textarea>
          </div>

          <div class="form-group">
            <label class="form-label" for="my-au-fb">
              ${getSocialMeta("facebook").iconHtml}
              <span>فيسبوك</span>
            </label>
            <input type="url" id="my-au-fb" class="form-control ltr-text" value="${escapeHtml(socials.facebook || "")}" />
          </div>

          <div class="form-group">
            <label class="form-label" for="my-au-ig">
              ${getSocialMeta("instagram").iconHtml}
              <span>إنستغرام</span>
            </label>
            <input type="url" id="my-au-ig" class="form-control ltr-text" value="${escapeHtml(socials.instagram || "")}" />
          </div>

          <div class="form-group">
            <label class="form-label" for="my-au-x">
              ${getSocialMeta("x").iconHtml}
              <span>إكس (X)</span>
            </label>
            <input type="url" id="my-au-x" class="form-control ltr-text" value="${escapeHtml(socials.x || "")}" />
          </div>

          <div class="form-group">
            <label class="form-label" for="my-au-tt">
              ${getSocialMeta("tiktok").iconHtml}
              <span>تيك توك</span>
            </label>
            <input type="url" id="my-au-tt" class="form-control ltr-text" value="${escapeHtml(socials.tiktok || "")}" />
          </div>
        </div>

        <div style="margin-top:14px;display:flex;justify-content:flex-end;">
          <button type="button" id="btn-save-my-au" class="btn btn-primary">
            <i data-lucide="save"></i>
            <span>حفظ التعديلات</span>
          </button>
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
  let uploadingCount = 0;

  const pubBtn = container.querySelector("#btn-pub-snippet");
  pubBtn?.addEventListener("click", async () => {
    const inp = container.querySelector("#au-new-snippet");
    const text = inp.value.trim();
    if (!text) return showToast("اكتب المقتطف الأول.", "warning");

    const ok = await confirmAction({
      title: "نشر المقتطف",
      message: "هل أنت متأكد من نشر هذا المقتطف في صفحتك العامة للقراء؟",
      confirmText: "نعم، انشر المقتطف",
      icon: "quote"
    });
    if (!ok) return;

    runButtonAction(
      pubBtn,
      async () => {
        await addDoc(collection(db, "author_snippets"), {
          authorId: au.id,
          authorName: au.name,
          authorEmail: (Store.user.email || "").toLowerCase(),
          text,
          hiddenByAdmin: false,
          createdAt: serverTimestamp()
        });
        inp.value = "";
        showToast("تم نشر مقتطفك في صفحتك بنجاح.", "success");
        await loadMySnippets();
        renderHub(container, ctx);
        return true;
      },
      { loadingText: "جاري النشر...", doneText: "تم النشر", restoreAfter: false }
    );
  });

  container.querySelectorAll("[data-del-mysnip]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({
        title: "حذف المقتطف",
        message: "هل أنت متأكد من حذف هذا المقتطف نهائياً؟",
        confirmText: "نعم، احذف",
        danger: true
      });
      if (!ok) return;

      const sId = btn.getAttribute("data-del-mysnip");
      runButtonAction(
        btn,
        async () => {
          await deleteDoc(doc(db, "author_snippets", sId));
          showToast("تم حذف المقتطف.", "info", 2200);
          await loadMySnippets();
          renderHub(container, ctx);
          return true;
        },
        { iconOnly: true, burst: false, restoreAfter: false }
      );
    });
  });

  container.querySelector("#my-au-av")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > MAX_AUTHOR_IMAGE_BYTES) {
      e.target.value = "";
      return showToast("يرجى اختيار صورة صالحة بحجم أقل من 8 ميجابايت.", "warning");
    }
    const st = container.querySelector("#my-au-av-st");
    uploadingCount++;
    st.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;color:var(--brand-600);"><span class="btn-spinner"></span><span>جاري رفع الصورة...</span></span>`;
    try {
      const res = await uploadAuthorMedia(file, avatarKey !== (au.avatarKey || "") ? avatarKey : "");
      avatarUrl = res.url;
      avatarKey = res.key;
      st.innerHTML = `<span style="color:var(--success);font-weight:700;">تم رفع الصورة، اضغط «حفظ التعديلات» لاعتمادها.</span>`;
    } catch (err) {
      st.textContent = err.message;
      showToast(err.message, "danger");
    } finally {
      uploadingCount = Math.max(0, uploadingCount - 1);
    }
  });

  container.querySelector("#my-au-bn")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > MAX_AUTHOR_IMAGE_BYTES) {
      e.target.value = "";
      return showToast("يرجى اختيار صورة بنر صالحة بحجم أقل من 8 ميجابايت.", "warning");
    }
    const st = container.querySelector("#my-au-bn-st");
    uploadingCount++;
    st.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;color:var(--brand-600);"><span class="btn-spinner"></span><span>جاري رفع البنر...</span></span>`;
    try {
      const res = await uploadAuthorMedia(file, bannerKey !== (au.bannerKey || "") ? bannerKey : "");
      bannerUrl = res.url;
      bannerKey = res.key;
      st.innerHTML = `<span style="color:var(--success);font-weight:700;">تم رفع البنر، اضغط «حفظ التعديلات» لاعتماده.</span>`;
    } catch (err) {
      st.textContent = err.message;
      showToast(err.message, "danger");
    } finally {
      uploadingCount = Math.max(0, uploadingCount - 1);
    }
  });

  const saveAuBtn = container.querySelector("#btn-save-my-au");
  saveAuBtn?.addEventListener("click", async () => {
    if (uploadingCount > 0) {
      return showToast("انتظر لحظة حتى يكتمل رفع الصور.", "warning");
    }

    const ok = await confirmAction({
      title: "حفظ تعديلات صفحة المؤلف",
      message: "هل أنت متأكد من حفظ وتحديث بيانات صفحتك العامة؟",
      confirmText: "نعم، احفظ التعديلات",
      icon: "save"
    });
    if (!ok) return;

    runButtonAction(
      saveAuBtn,
      async () => {
        const updates = {
          avatarUrl: safeUrl(avatarUrl),
          avatarKey,
          bannerUrl: safeUrl(bannerUrl),
          bannerKey,
          bio: container.querySelector("#my-au-bio").value.trim(),
          // روابط https فقط عند الحفظ أيضاً، لا عند العرض فقط
          socialLinks: {
            facebook: safeUrl(container.querySelector("#my-au-fb").value),
            instagram: safeUrl(container.querySelector("#my-au-ig").value),
            x: safeUrl(container.querySelector("#my-au-x").value),
            tiktok: safeUrl(container.querySelector("#my-au-tt").value)
          },
          updatedAt: serverTimestamp()
        };
        const prevAvatarKey = au.avatarKey, prevBannerKey = au.bannerKey;
        await updateDoc(doc(db, "authors", au.id), updates);
        if (prevAvatarKey && prevAvatarKey !== avatarKey) await deleteFromBridge(prevAvatarKey);
        if (prevBannerKey && prevBannerKey !== bannerKey) await deleteFromBridge(prevBannerKey);
        Object.assign(au, updates);
        notifyStore();
        showToast("تم تحديث صفحتك كمؤلف بنجاح.", "success");
        return true;
      },
      { loadingText: "جاري الحفظ...", doneText: "تم الحفظ", burst: true }
    );
  });
}

/* ============================================================================
 * 5. الدعم الفني (مع عرض كامل لنص التذكرة ورد الإدارة) والإعدادات
 * ========================================================================== */

function renderSupportTab() {
  if (!Store.user) {
    return `
      <section class="glass-card empty-state">
        <i data-lucide="life-buoy"></i>
        <p>سجّل دخولك عشان تقدر تبعت تذكرة دعم فني وتتابع الرد.</p>
      </section>
    `;
  }
  const wa = normalizeWhatsAppNumber(Store.settings.supportWhatsapp || "");

  return `
    <div class="two-col-grid">
      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:12px;">
          <i data-lucide="message-square-plus"></i>
          <span>تواصل مع الدعم الفني</span>
        </h2>

        <div class="form-group" style="margin-bottom:10px;">
          <label class="form-label" for="sup-sub">
            <i data-lucide="tag"></i>
            <span>الموضوع *</span>
          </label>
          <input type="text" id="sup-sub" class="form-control" placeholder="مثال: استفسار عن طلب أو اشتراك..." />
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label class="form-label" for="sup-msg">
            <i data-lucide="align-right"></i>
            <span>التفاصيل *</span>
          </label>
          <textarea id="sup-msg" class="form-control" placeholder="اشرح استفسارك أو مشكلتك بالتفصيل..."></textarea>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="btn-sup-send" class="btn btn-primary">
            <i data-lucide="send"></i>
            <span>إرسال التذكرة</span>
          </button>
          ${wa ? `
            <a href="https://wa.me/${wa}" target="_blank" rel="noopener" class="btn btn-success">
              <i data-lucide="message-circle"></i>
              <span>واتساب الدعم</span>
            </a>
          ` : ""}
        </div>
      </section>

      <section class="glass-card section-card">
        <h2 class="section-title" style="margin-bottom:12px;">
          <i data-lucide="inbox"></i>
          <span>تذاكرك (${hubState.tickets.length})</span>
        </h2>
        ${hubState.tickets.length === 0 ? `
          <div class="empty-state" style="padding:20px 10px;">
            <i data-lucide="inbox"></i>
            <p>لا توجد تذاكر دعم سابقة.</p>
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${hubState.tickets.map((t) => {
              const replyText = t.adminReply || t.reply || t.response || "";
              const stLabel =
                t.status === "answered" ? "تم الرد" : t.status === "closed" ? "مغلقة" : "قيد المراجعة";
              const stCls =
                t.status === "answered" ? "badge-success" : t.status === "closed" ? "badge-neutral" : "badge-warning";
              const stIcon =
                t.status === "answered" ? "check-circle-2" : t.status === "closed" ? "lock" : "clock";

              return `
                <article class="ticket-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <strong style="font-size:0.95rem;">${escapeHtml(t.subject || "تذكرة دعم")}</strong>
                    <span class="badge ${stCls}">
                      <i data-lucide="${stIcon}"></i>
                      <span>${stLabel}</span>
                    </span>
                  </div>

                  <small class="text-muted" style="display:inline-flex;align-items:center;gap:4px;">
                    <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                    <span>${formatDateArabic(t.updatedAt || t.createdAt)}</span>
                  </small>

                  ${t.message ? `
                    <p style="font-size:0.86rem;color:var(--text-secondary);line-height:1.7;white-space:pre-line;">
                      ${escapeHtml(t.message)}
                    </p>
                  ` : ""}

                  ${replyText ? `
                    <div class="ticket-reply-box">
                      <strong style="display:inline-flex;align-items:center;gap:6px;">
                        <i data-lucide="message-square-reply" style="width:15px;height:15px;"></i>
                        <span>رد الدعم الفني:</span>
                      </strong>
                      <p style="margin-top:3px;white-space:pre-line;line-height:1.7;">${escapeHtml(replyText)}</p>
                    </div>
                  ` : ""}
                </article>
              `;
            }).join("")}
          </div>
        `}
      </section>
    </div>
  `;
}

function bindSupportEvents(container, ctx) {
  const sendBtn = container.querySelector("#btn-sup-send");
  sendBtn?.addEventListener("click", async () => {
    const subEl = container.querySelector("#sup-sub");
    const msgEl = container.querySelector("#sup-msg");
    const subject = subEl.value.trim();
    const message = msgEl.value.trim();
    if (!subject || !message) return showToast("يرجى كتابة الموضوع والتفاصيل.", "warning");

    const ok = await confirmAction({
      title: "إرسال تذكرة الدعم",
      message: "هل أنت متأكد من إرسال هذه الرسالة إلى فريق الدعم الفني؟",
      confirmText: "نعم، أرسل التذكرة",
      icon: "send"
    });
    if (!ok) return;

    runButtonAction(
      sendBtn,
      async () => {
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
        subEl.value = "";
        msgEl.value = "";
        showToast("تم استلام تذكرتك، وسنرد عليك قريباً.", "success");
        await loadTickets();
        renderHub(container, ctx);
        return true;
      },
      { loadingText: "جاري الإرسال...", doneText: "تم الإرسال", restoreAfter: false }
    );
  });
}

function renderSettingsTab() {
  const vip = isVipSubscriber();
  const appName = Store.labels.appName || "SAAD";
  const persona = getSavedPersona();
  const personaMeta = getPersonaMeta(persona);
  const aPrefs = getAssistantPrefs();
  const switchRow = (id, title, desc, checked, disabled = false) => `
    <div class="sa-setting-row ${disabled ? "is-disabled" : ""}">
      <div class="sa-setting-text"><strong>${title}</strong><small>${desc}</small></div>
      <label class="sa-switch">
        <input type="checkbox" id="${id}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""} aria-label="${title}" />
        <span class="sa-switch-track" aria-hidden="true"></span>
      </label>
    </div>`;
  const currentTheme = document.documentElement.getAttribute("data-sfq-theme") === "dark" ? "dark" : "light";
  return `
    <div class="two-col-grid account-settings-grid">
      <section class="glass-card section-card settings-card-appearance" aria-label="المظهر">
        <h2 class="section-title"><i data-lucide="${currentTheme === "dark" ? "moon" : "sun"}"></i><span>المظهر والألوان</span></h2>
        <p class="text-muted" style="font-size:0.89rem;line-height:1.75;">
          اختر مظهرك المريح: الورقي الفاتح الدافئ (الافتراضي للمتجر) أو الداكن الدافئ المريح للعين ليلاً.
        </p>
        <div class="sfq-theme-seg" role="radiogroup" aria-label="اختيار مظهر المتجر">
          <button type="button" class="btn btn-sm ${currentTheme === "light" ? "btn-primary" : "btn-ghost"}" data-set-store-theme="light" role="radio" aria-checked="${currentTheme === "light"}">
            <i data-lucide="sun"></i><span>فاتح ورقي</span>
          </button>
          <button type="button" class="btn btn-sm ${currentTheme === "dark" ? "btn-primary" : "btn-ghost"}" data-set-store-theme="dark" role="radio" aria-checked="${currentTheme === "dark"}">
            <i data-lucide="moon"></i><span>داكن دافئ</span>
          </button>
        </div>
      </section>
      ${Store.user ? `<section class="glass-card section-card" aria-label="الإعدادات والأمان"><h2 class="section-title"><i data-lucide="shield-check"></i><span>الإعدادات والأمان</span></h2><p class="form-hint">تطبيق المصادقة ومفتاح المرور والبريد وكلمة المرور وأكواد الاستعادة، من حسابك هنا.</p><button type="button" class="btn btn-primary btn-sm" data-open-security><i data-lucide="key-round"></i><span>فتح الإعدادات والأمان</span></button></section>` : ""}
      ${Store.user ? `<section class="glass-card section-card" aria-label="منطقة الشحن">
        <h2 class="section-title"><i data-lucide="map-pin"></i><span>منطقتي للشحن</span></h2>
        <p class="form-hint">بلدك ومحافظتك ومدينتك الحقيقية لازمة لحساب الشحن وتوصيل الكتب الورقية، وتُستخدم افتراضياً في طلباتك مع إمكان تغيير عنوان طلب بعينه عند إتمامه.</p>
        <div class="form-group full-span"><label class="form-label" for="settings-zone"><span>ابحث عن منطقتك</span></label>${zoneSearchHtml("settings-zone", profileRegion())}</div>
      </section>` : ""}
      ${Store.user ? `<section class="glass-card section-card" aria-label="صورة حسابي الموحدة">
        <h2 class="section-title"><i data-lucide="camera"></i><span>صورة حسابي</span></h2>
        <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          ${(Store.userProfile?.avatarUrl||Store.userProfile?.photoURL) ? `<img src="${escapeHtml(safeUrl(Store.userProfile.avatarUrl||Store.userProfile.photoURL))}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover" />` : `<span style="width:72px;height:72px;border-radius:50%;display:grid;place-items:center;background:var(--bg-paper-alt)"><i data-lucide="user-round"></i></span>`}
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" id="btn-my-photo" class="btn btn-primary btn-sm"><i data-lucide="image-plus"></i><span>${Store.userProfile?.avatarUrl ? "تغيير الصورة" : "إضافة صورة"}</span></button>
            ${Store.userProfile?.avatarUrl ? `<button type="button" id="btn-my-photo-remove" class="btn btn-ghost btn-sm"><i data-lucide="trash-2"></i><span>إزالة</span></button>` : ""}
          </div>
        </div>
        <p class="text-muted" style="font-size:.88rem">صورة واحدة لحسابك تنعكس فوراً في المتجر والكنترول والتطبيق والمساعد.</p>
        <input type="file" id="input-my-photo" accept="image/*" hidden />
      </section>` : ""}
      ${(window.__assistantAccessAllowed ?? (feature("assistant.mai") && feature("assistant.surface.store") && (Store.user ? (feature("assistant.audience.accounts") || feature("assistant.audience.authors") || feature("assistant.audience.employees")) : feature("assistant.audience.public")))) ? `<section class="glass-card section-card settings-card-assistant" aria-label="إعدادات المساعد الشخصي">
        <h2 class="section-title">
          <i data-lucide="messages-square"></i>
          <span>إعدادات المساعد الشخصي</span>
        </h2>
        ${Store.user ? `
          <p class="text-muted" style="font-size:0.89rem;line-height:1.75;">
            كل ما يخص مساعدك يُدار من هنا فقط. اختيارك الحالي:
            <strong>${escapeHtml(personaMeta.name)}</strong> — ${escapeHtml(personaMeta.role)}.
            المساعد متاح لأصحاب الحسابات المسجلة فقط، وتُحفظ إعداداتك في حسابك وعلى هذا الجهاز وتُطبَّق فوراً.
          </p>
          ${switchRow("sa-pref-visible", "إظهار المساعد", "صورته في الشريط السفلي تفتح محادثته داخل الموقع. إخفاؤه يزيل الصورة والمحادثة معاً، وإعادة إظهاره من هنا.", aPrefs.visible)}
          <div class="sa-setting-row ${!aPrefs.visible ? "is-disabled" : ""}" style="flex-direction:column;align-items:stretch;">
            <div class="sa-setting-text">
              <strong>شخصية المساعد</strong>
              <small>التنقّل بين مي وراوي من إعدادات حسابك فقط.</small>
            </div>
            ${buildPersonaSwitchHtml(persona)}
          </div>
        ` : `
          <p class="text-muted" style="font-size:0.89rem;line-height:1.75;">
            المساعد الشخصي (مي / راوي) متاح لأصحاب الحسابات المسجلة فقط.
            سجّل دخولك عشان تختار شخصية مساعدك وتتحدث معه.
          </p>
          <button type="button" id="btn-set-assistant-login" class="btn btn-primary btn-sm" style="width:fit-content;">
            <i data-lucide="log-in"></i>
            <span>تسجيل الدخول أو إنشاء حساب</span>
          </button>
        `}
      </section>` : ""}
      <section class="glass-card section-card settings-card-subscription ${vip ? "vip-shimmer-card" : ""}">
        <h2 class="section-title">
          <i data-lucide="crown" class="icon-pulse"></i>
          <span>اشتراك تطبيق «${escapeHtml(appName)}»</span>
        </h2>
        <p class="text-muted" style="font-size:0.89rem;line-height:1.75;">
          ${vip
            ? `باقتك النشطة: <strong>${escapeHtml(Store.subscription?.packageName || "مفعّلة")}</strong> — صالحة حتى <strong>${Store.subscription?.expiresAt ? formatDateArabic(Store.subscription.expiresAt) : "مفتوح"}</strong>${subRemainingDays() !== null ? ` — باقي لك <strong>${subRemainingDays()} يوم</strong>` : ""}.${subRemainingDays() !== null && subRemainingDays() <= 7 ? ` <strong style="color:var(--danger,#B3261E);">اشتراكك يقترب من الانتهاء — جدّده حتى لا ينقطع وصولك.</strong>` : ""}`
            : `اشترك في تطبيق «${escapeHtml(appName)}» وافتح كل الكتب الرقمية المحمية بدون حدود.`
          }
        </p>
        <button type="button" id="btn-set-go-subs" class="btn btn-primary btn-sm" style="width:fit-content;">
          <i data-lucide="crown"></i>
          <span>${vip ? "إدارة وتمديد الاشتراك" : "استعرض الباقات واشترك"}</span>
          <i data-lucide="arrow-left"></i>
        </button>
      </section>

      <section class="glass-card section-card settings-card-policies">
        <h2 class="section-title">
          <i data-lucide="file-text"></i>
          <span>الصفحات والسياسات الرسمية</span>
        </h2>
        <button type="button" class="btn btn-ghost btn-block" style="justify-content:flex-start;" data-hub-pg="about">
          <i data-lucide="info"></i><span>عن الدار والمنصة</span>
        </button>
        <button type="button" class="btn btn-ghost btn-block" style="justify-content:flex-start;" data-hub-pg="privacy">
          <i data-lucide="shield-check"></i><span>سياسة الخصوصية</span>
        </button>
        <button type="button" class="btn btn-ghost btn-block" style="justify-content:flex-start;" data-hub-pg="terms">
          <i data-lucide="file-text"></i><span>شروط الاستخدام</span>
        </button>
        <button type="button" class="btn btn-ghost btn-block" style="justify-content:flex-start;" data-hub-pg="shipping">
          <i data-lucide="truck"></i><span>سياسة الشحن</span>
        </button>
        <button type="button" class="btn btn-ghost btn-block" style="justify-content:flex-start;" data-hub-pg="returns">
          <i data-lucide="rotate-ccw"></i><span>سياسة الإرجاع والاستبدال</span>
        </button>
      </section>
      <section class="glass-card section-card settings-card-notifications">
        <h2 class="section-title">
          <i data-lucide="bell-ring"></i>
          <span>تحديثات الطلب والفاتورة</span>
        </h2>
        <p class="text-muted" style="font-size:0.89rem;line-height:1.75;">
          تصلك تحديثات حالة طلبك وفاتورتك واشتراكك على بريدك وواتساب معاً افتراضياً.
          رسائل المعاملة الضرورية (تأكيد الطلب، الفاتورة، الشحن، التسليم) لا تتوقف بإلغاء التسويقي.
        </p>
        <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="pref-email" checked /> <span>تحديثات البريد الإلكتروني</span></label>
        <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="pref-whatsapp" checked /> <span>تحديثات واتساب على رقمي المسجل</span></label>
        <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="pref-marketing" /> <span>رسائل تسويقية وعروض الدار (اختياري)</span></label>
        <button type="button" id="btn-save-notify-prefs" class="btn btn-primary btn-sm" style="width:fit-content;">
          <i data-lucide="check"></i><span>حفظ التفضيلات</span>
        </button>
      </section>
    </div>
  `;
}

function bindSettingsEvents(container, ctx) {
  container.querySelectorAll("[data-set-store-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-set-store-theme") === "dark" ? "dark" : "light";
      window.SafaqatSetStoreTheme?.(next);
      showToast(next === "dark" ? "تم تفعيل الوضع الداكن الدافئ." : "تم تفعيل الوضع الفاتح الورقي.", "success", 2200);
      renderHub(container, ctx);
    });
  });
  bindZoneSearch(container, "settings-zone", async (sel) => {
    if (!sel.country) return;
    await saveProfileRegion(sel); showToast("حُفظت منطقتك في حسابك.", "success"); renderHub(container, ctx);
  });
  const saveMyPhoto = async (avatarUrl, avatarKey="") => {
    await setDoc(doc(db,"users",Store.user.uid),{avatarUrl,photoURL:avatarUrl,avatarKey,updatedAt:serverTimestamp()},{merge:true});
    Store.userProfile={...(Store.userProfile||{}),avatarUrl,photoURL:avatarUrl,avatarKey}; notifyStore(); renderHub(container,ctx);
  };
  container.querySelector("#btn-my-photo")?.addEventListener("click",()=>container.querySelector("#input-my-photo")?.click());
  container.querySelector("#input-my-photo")?.addEventListener("change",async(e)=>{
    const file=e.target.files?.[0]; if(!file) return;
    const photoBtn = container.querySelector("#btn-my-photo");
    if (photoBtn) {
      await runButtonAction(photoBtn, async () => {
        try {
          const res=await uploadAuthorMedia(file);
          await saveMyPhoto(safeUrl(res.url),res.key||"");
          showToast("تم تحديث صورتك في كل المنصة.","success");
          return true;
        } catch (err) {
          showToast(err?.message||"تعذر رفع الصورة.","danger");
          return false;
        }
      }, { loadingText: "جارٍ الرفع...", doneText: "تم التحديث", restoreAfter: true });
    } else {
      try{ const res=await uploadAuthorMedia(file); await saveMyPhoto(safeUrl(res.url),res.key||""); showToast("تم تحديث صورتك في كل المنصة.","success"); }
      catch(err){ showToast(err?.message||"تعذر رفع الصورة.","danger"); }
    }
    e.target.value = "";
  });
  container.querySelector("#btn-my-photo-remove")?.addEventListener("click",async(e)=>{
    const btn = e.currentTarget;
    const ok = await confirmAction({
      title: "إزالة صورة الحساب",
      message: "هل أنت متأكد من إزالة صورتك الشخصية من حسابك؟",
      confirmText: "نعم، إزالة",
      cancelText: "تراجع",
      danger: true
    });
    if (!ok) return;
    runButtonAction(btn, async () => {
      try {
        await saveMyPhoto("","");
        showToast("أُزيلت صورتك.","success");
        return true;
      } catch (err) {
        showToast(err?.message || "تعذر إزالة الصورة حالياً.", "danger");
        return false;
      }
    }, { loadingText: "جارٍ الإزالة...", doneText: "أُزيلت" });
  });
  /* حفظ إعدادات المساعد: محلياً فوراً + في حساب المستخدم (users/{uid}.assistantPrefs) */
  const persistAssistantPrefs = async (patch = {}) => {
    const prefs = saveAssistantPrefs(patch);
    let synced = true;
    try {
      window.dispatchEvent(new CustomEvent("safaqat:assistant-prefs", { detail: prefs }));
    } catch (_) {}
    if (Store.user?.uid) {
      try {
        await setDoc(doc(db, "users", Store.user.uid), {
          assistantPrefs: { ...prefs, persona: getSavedPersona(), personaUpdatedAt: getPersonaUpdatedAt() },
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (_) {
        synced = false;
      }
    }
    return { prefs, synced };
  };
  const bindAssistantToggle = (id, toPatch, toastOn, toastOff) => {
    container.querySelector(id)?.addEventListener("change", async (e) => {
      if (!Store.user) {
        ctx.promptLogin?.("المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أولاً.");
        return;
      }
      const toggleEl = e.target;
      const on = toggleEl.checked === true;
      toggleEl.disabled = true;
      toggleEl.setAttribute("aria-busy", "true");
      const { synced } = await persistAssistantPrefs(toPatch(on));
      toggleEl.disabled = false;
      toggleEl.removeAttribute("aria-busy");
      showToast(synced ? (on ? toastOn : toastOff) : "حُفظت الإعدادات محلياً وتعذرت المزامنة مع السحابة.", synced ? "success" : "warning");
      renderHub(container, ctx);
    });
  };
  bindAssistantToggle("#sa-pref-visible", (on) => ({ visible: on }),
    "المساعد ظاهر الآن: صورته في الشريط السفلي تفتح محادثته.", "تم إخفاء المساعد كلياً. أعد إظهاره من هنا متى شئت.");
  // إعدادات المساعد: اختيار مي/راوي من إعدادات الحساب الشخصية فقط (للمسجلين)
  container.querySelector("#btn-set-assistant-login")?.addEventListener("click", () => {
    ctx.promptLogin?.("المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أو أنشئ حسابك عشان تختار مساعدك (مي أو راوي) وتتحدث معه.");
  });
  container.querySelectorAll("[data-pick-persona]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!Store.user) {
        ctx.promptLogin?.("المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أولاً.");
        return;
      }
      if (!getAssistantPrefs().visible || btn.dataset.busy === "1") return;
      const allPersonaBtns = [...container.querySelectorAll("[data-pick-persona]")];
      allPersonaBtns.forEach((b) => { b.disabled = true; b.dataset.busy = "1"; b.setAttribute("aria-busy", "true"); });
      const picked = savePersona(btn.getAttribute("data-pick-persona"));
      try {
        window.dispatchEvent(new CustomEvent("safaqat:assistant-persona", { detail: { persona: picked } }));
      } catch (_) {}
      const { synced } = await persistAssistantPrefs({});
      allPersonaBtns.forEach((b) => { b.disabled = false; delete b.dataset.busy; b.removeAttribute("aria-busy"); });
      showToast(
        synced ? `مساعدك الآن: ${getPersonaMeta(picked).name}` : `تم التبديل محلياً إلى ${getPersonaMeta(picked).name} وتعذرت المزامنة.`,
        synced ? "success" : "warning"
      );
      renderHub(container, ctx);
    });
  });
  // تفضيلات تحديثات العميل: users/{uid}.notificationPrefs (يقرأها مركز الكنترول والجسر)
  if (Store.user?.uid) {
    getDoc(doc(db, "users", Store.user.uid)).then((snap) => {
      const remoteAssistant = snap.exists() ? snap.data().assistantPrefs : null;
      if (remoteAssistant && typeof remoteAssistant === "object" && !container.dataset.saPrefsSynced) {
        container.dataset.saPrefsSynced = "1";
        const before = JSON.stringify({ ...getAssistantPrefs(), persona: getSavedPersona() });
        const remoteAt = Number(remoteAssistant.personaUpdatedAt || 0);
        if ((remoteAssistant.persona === "mai" || remoteAssistant.persona === "rawi") && remoteAt >= getPersonaUpdatedAt()) savePersona(remoteAssistant.persona, remoteAt || Date.now());
        saveAssistantPrefs(remoteAssistant);
        const after = JSON.stringify({ ...getAssistantPrefs(), persona: getSavedPersona() });
        if (before !== after) {
          try {
            window.dispatchEvent(new CustomEvent("safaqat:assistant-persona", { detail: { persona: getSavedPersona() } }));
            window.dispatchEvent(new CustomEvent("safaqat:assistant-prefs", { detail: getAssistantPrefs() }));
          } catch (_) {}
          renderHub(container, ctx);
          return;
        }
      }
      const prefs = snap.exists() ? (snap.data().notificationPrefs || {}) : {};
      const set = (id, v) => { const el = container.querySelector(id); if (el) el.checked = v; };
      set("#pref-email", prefs.email !== false);
      set("#pref-whatsapp", prefs.whatsapp !== false && prefs.whatsappOptIn !== false);
      set("#pref-marketing", prefs.marketing === true);
    }).catch(() => {});
    container.querySelector("#btn-save-notify-prefs")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      runButtonAction(btn, async () => {
        const whatsapp = container.querySelector("#pref-whatsapp")?.checked === true;
        try {
          await updateDoc(doc(db, "users", Store.user.uid), {
            notificationPrefs: {
              email: container.querySelector("#pref-email")?.checked === true,
              whatsapp,
              whatsappOptIn: whatsapp,
              marketing: container.querySelector("#pref-marketing")?.checked === true
            },
            updatedAt: serverTimestamp()
          });
          showToast("تم حفظ تفضيلات التحديثات.", "success");
          return true;
        } catch (_) {
          showToast("تعذر حفظ التفضيلات، حاول مرة أخرى.", "danger");
          return false;
        }
      }, { loadingText: "جارٍ الحفظ...", doneText: "تم الحفظ" });
    });
  }
  container.querySelector("#btn-set-go-subs")?.addEventListener("click", () => ctx.navigate("subscriptions"));
  container.querySelectorAll("[data-hub-pg]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.openOfficialPage(btn.getAttribute("data-hub-pg")));
  });
}

/* ============================================================================
 * 6. فاتورة PDF الرسمية للعميل (بانر أحمر + نصوص بيضاء للشعار الأبيض + أيقونات SVG)
 * ========================================================================== */

function buildClientOrderPdfHtml(order) {
  const currency = orderCurrencySymbol(order, Store.settings.currency || "ج.م");
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const brandColor = Store.branding.primaryColor || "#C4324B";
  const brandDark = Store.branding.primaryDark || "#A3243A";
  const logoUrl = Store.branding.logoUrl || "";
  const code = String(order.orderNumber || order.id.slice(0, 12)).replace(/^#/, "");
  const st = ORDER_STATUS_META[order.status] || { label: order.status || "جديد" };
  const mapsUrl = order.location?.mapsUrl || "";
  const payLabel = PAYMENT_MODE_LABELS[order.paymentMode] || "الدفع عند الاستلام";

  return buildOfficialPdfTemplate({
    siteName,
    docSubtitle: "فاتورة عميل رسمية معتمدة",
    logoUrl,
    brandColor,
    brandDark,
    invoiceCode: code,
    issueDate: formatDateArabic(order.createdAt),
    statusLabel: st.label,
    recipientRows: [
      { icon: "user", label: "اسم المستلم", value: order.customer?.name || "—" },
      { icon: "phone", label: "رقم الجوال", value: order.customer?.phone || "—", ltr: true },
      { icon: "pin", label: "عنوان التوصيل", value: order.location?.address || order.customer?.address || "—" }
    ],
    metaRows: [
      { icon: "creditCard", label: "طريقة الدفع", value: `${payLabel} — ${paymentInfoLabel(order).status}${paymentInfoLabel(order).txn ? ` — رقم عملية PayPal: ${paymentInfoLabel(order).txn}` : ""}` },
      { icon: "calendar", label: "تاريخ الطلب", value: formatDateArabic(order.createdAt) },
      { icon: "truck", label: "الشحن", value: `${formatCurrency(Number(order.shipping) || 0, currency)}${order.shippingZone ? ` — ${[order.shippingZone.country, order.shippingZone.region, order.shippingZone.city].filter(Boolean).join("، ")}` : ""}` },
      ...(etaText(order.shippingEtaDaysMin, order.shippingEtaDaysMax)
        ? [{ icon: "clock", label: "مدة التوصيل", value: etaText(order.shippingEtaDaysMin, order.shippingEtaDaysMax).replace("مدة التوصيل التقديرية: ", "") }]
        : [])
    ],
    tableHeaders: [
      { label: "المنتج", align: "right" },
      { label: "الكمية", align: "center" },
      { label: "سعر الوحدة", align: "center" },
      { label: "الإجمالي", align: "left" }
    ],
    tableRows: (order.items || []).map((it) => {
      const qty = Number(it.qty || 1);
      const unit = Number(it.unitPrice || 0);
      return [
        { value: it.title || "منتج", bold: true, align: "right" },
        { value: String(qty), align: "center" },
        { value: formatCurrency(unit, currency), align: "center" },
        { value: formatCurrency(unit * qty, currency), bold: true, align: "left" }
      ];
    }),
    subtotalText: formatCurrency(order.subtotal || order.total || 0, currency),
    discountLabel: order.couponCode ? `قيمة التوفير (${order.couponCode})` : "قيمة التوفير",
    discountText: Number(order.discount || 0) > 0 ? formatCurrency(order.discount, currency) : "",
    shippingText: order.shippingStatus === "price_to_confirm" || order.shippingPriced === false
      ? "يُؤكَّد قبل الشحن"
      : formatCurrency(Number(order.shipping) || 0, currency),
    totalText: formatCurrency(order.total || 0, currency),
    mapsUrl,
    footerNote: `شكراً لتسوقك من ${siteName} — يمكنك متابعة حالة تجهيز وشحن طلبك لحظياً من قسم «طلباتي» داخل حسابك باستخدام رقم الفاتورة المرجعي.`
  });
}
