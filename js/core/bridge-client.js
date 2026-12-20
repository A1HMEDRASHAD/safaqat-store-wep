import { getFreshIdToken } from "./firebase-client.js";

export const BRIDGE_BASE_URL = "https://api.safaqatkitabiya.com";

async function postFile(file, folder, oldKey = "") {
  const token = await getFreshIdToken();
  if (!token) throw new Error("سجّل دخولك الأول عشان تقدر ترفع الصورة.");

  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", folder);
  if (oldKey) formData.append("oldKey", oldKey);

  const res = await fetch(`${BRIDGE_BASE_URL}/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.message || `تعذر رفع الصورة (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function uploadAuthorMedia(file, oldKey = "") {
  return await postFile(file, "public/avatars", oldKey);
}

/** حذف ملف قديم من الخزنة بعد استبداله وحفظ الجديد (قاعدة الاستبدال العامة) */
export async function deleteFromBridge(key) {
  if (!key) return;
  const token = await getFreshIdToken().catch(() => null);
  if (!token) return;
  await fetch(`${BRIDGE_BASE_URL}/delete`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ key })
  }).catch(() => {});
}

/**
 * رفع صورة إيصال التحويل البنكي للاشتراكات في المسار الخاص فقط (لا بديل عام).
 */
export async function uploadTransferReceipt(file) {
  return await postFile(file, "private/receipts");
}

async function bridgePost(path, payload, { idempotencyKey = "" } = {}) {
  const token = await getFreshIdToken().catch(() => null);
  if (!token) throw new Error("سجّل دخولك بحساب وبريد موثّق أولاً.");
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await fetch(`${BRIDGE_BASE_URL}${path}`, {
    method: "POST", headers, body: JSON.stringify(payload || {}),
    signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.message || `تعذر إتمام الطلب حالياً (${res.status}).`);
    err.code = data.code || "";
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * إنشاء طلب كتب عبر الجسر مسعّراً خادمياً: المتصفح يرسل معرّفات الكتب
 * والكميات ورمز الكوبون وبيانات التوصيل فقط — لا سعر ولا إجمالي ولا خصم
 * ولا شحن. الجسر يقرأ الأسعار والمخزون والكوبون والشحن من عنده ويعيد
 * المبالغ النهائية والفاتورة. مفتاح عدم تكرار يجعل إعادة الإرسال آمنة.
 */
export async function createBookOrderViaBridge({ items, couponCode = "", customer, mapsUrl = "", paymentMode = "", idempotencyKey = "", shipping = null } = {}) {
  return bridgePost("/orders/create", {
    items: (items || []).map((i) => ({ bookId: i.id || i.bookId, qty: i.qty, type: i.type || "book" })),
    couponCode: couponCode || undefined,
    customer, mapsUrl: mapsUrl || undefined,
    // منطقة الشحن المختارة فقط؛ السعر والمدة يحسمهما الجسر من إعداداته
    shipping: shipping && (shipping.country || shipping.region || shipping.city)
      ? { country: shipping.country || "", region: shipping.region || "", city: shipping.city || "" }
      : undefined,
    paymentMode: paymentMode || undefined,
    // الدفع الإلكتروني: الفاتورة تُصدر بعد الالتقاط؛ غيره تُرسل فوراً
    sendInvoice: paymentMode !== "paypal"
  }, { idempotencyKey });
}

/** معاينة كوبون خادمية محدودة المعدل؛ لا قراءة coupons مباشرة من المتصفح. */
export async function previewCouponViaBridge(code) {
  const data = await bridgePost("/coupons/preview", { code });
  return data.coupon || null;
}

/** كوبونات autoApply المعلنة من الجسر؛ لا سرد coupons من المتصفح. */
export async function getAutoCouponsViaBridge() {
  const res = await fetch(`${BRIDGE_BASE_URL}/coupons/auto`).catch(() => null);
  if (!res?.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.coupons) ? data.coupons : [];
}

/** مؤلف الحساب المسجل المرتبط ببريده فقط؛ لا بريد مؤلف آخر يصل المتصفح. */
export async function getMyAuthorViaBridge() {
  const token = await getFreshIdToken().catch(() => null);
  if (!token) return null;
  const res = await fetch(`${BRIDGE_BASE_URL}/authors/me`, {
    headers: { Authorization: `Bearer ${token}` }
  }).catch(() => null);
  if (!res?.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data.author || null;
}

/** إنشاء طلب اشتراك عبر الجسر: باقة وكوبون وبيانات فقط، السعر والمدة خادميان. */
export async function createSubscriptionOrderViaBridge(payload = {}) {
  const { idempotencyKey = "", ...body } = payload;
  return bridgePost("/subscriptions/order", {
    ...body,
    sendInvoice: body.paymentMode !== "paypal"
  }, { idempotencyKey });
}

/** تجربة مجانية خادمية: المدة من وثيقة الباقة عند الجسر لا من المتصفح. */
export async function createTrialViaBridge(packageId) {
  return bridgePost("/subscriptions/trial", { packageId });
}

/** إلغاء طلب العميل خادمياً عبر الجسر؛ قواعد Firestore تمنع تحديث orders مباشرة. */
export async function cancelOrderViaBridge(orderId) {
  return bridgePost("/orders/cancel", { orderId });
}
export async function markOrderWhatsappSentViaBridge(orderId) {
  return bridgePost("/orders/whatsapp-sent", { orderId });
}

/** إلغاء التجديد التلقائي خادمياً من وثيقة اشتراك العميل نفسه. */
export async function cancelAutoRenewViaBridge() {
  return bridgePost("/subscriptions/cancel-auto-renew", {});
}

let paymentsConfigCache = null;
let paymentsConfigAt = 0;
let paymentsConfigPromise = null;
const CONFIG_TTL_MS = 5 * 60 * 1000;
/** إعداد الدفع العام من الجسر (شحن ثابت حالي وحالة الدفع) بلا أسرار. */
export async function getPaymentsConfig() {
  if (paymentsConfigCache && Date.now() - paymentsConfigAt < CONFIG_TTL_MS) return paymentsConfigCache;
  if (paymentsConfigPromise) return paymentsConfigPromise;
  paymentsConfigPromise = (async () => {
    const res = await fetch(`${BRIDGE_BASE_URL}/payments/config`, {
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.message || "تعذر قراءة إعداد الدفع.");
    paymentsConfigCache = data;
    paymentsConfigAt = Date.now();
    return data;
  })().finally(() => { paymentsConfigPromise = null; });
  return paymentsConfigPromise;
}

const PENDING_PAYMENT_KEY = "safaqat_pending_paypal";

/**
 * إنشاء طلب PayPal عبر الجسر (خلف مفتاح payments.online المطفأ افتراضياً):
 * نوع ومعرّف طلب فقط — المبلغ من وثيقة الطلب المسعّرة خادمياً عند الجسر.
 * تُحفظ المحاولة محلياً قبل التحويل لتُستكمل بالالتقاط عند العودة.
 * يُرفض أي رابط موافقة خارج paypal.com.
 */
export async function createOnlinePaymentSession(kind, id) {
  const { buildOnlinePaymentRequest, isAllowedApprovalUrl, serializePendingPayment } =
    await import("./online-payment.js");
  const payload = buildOnlinePaymentRequest(kind, id);
  if (!payload) throw new Error("طلب الدفع غير صالح.");
  const data = await bridgePost("/payments/paypal/create", payload);
  if (!isAllowedApprovalUrl(data.approveUrl)) {
    throw new Error("تعذر بدء الدفع الإلكتروني حالياً، طلبك محفوظ ويمكنك إكمال الدفع لاحقاً.");
  }
  try {
    sessionStorage.setItem(PENDING_PAYMENT_KEY,
      serializePendingPayment(payload.kind, payload.orderId, data.paypalOrderId));
  } catch (_) { /* التخزين المحلي اختياري؛ الالتقاط ممكن من طلباتي */ }
  return { approvalUrl: data.approveUrl, paypalOrderId: data.paypalOrderId, amount: data.amount, currency: data.currency };
}

/** التقاط دفع PayPal عبر الجسر بمعرّفات فقط؛ الجسر يطابق ويلتقط ويوسم مدفوعاً. */
export async function captureOnlinePayment(kind, orderId, paypalOrderId) {
  const { buildOnlinePaymentRequest } = await import("./online-payment.js");
  const payload = buildOnlinePaymentRequest(kind, orderId, paypalOrderId);
  if (!payload?.paypalOrderId) throw new Error("بيانات تأكيد الدفع غير مكتملة.");
  const data = await bridgePost("/payments/paypal/capture", payload);
  try { sessionStorage.removeItem(PENDING_PAYMENT_KEY); } catch (_) {}
  return data;
}

/**
 * استكمال عودة PayPal عند فتح المتجر: إن وُجدت محاولة معلّقة ورمز عودة
 * مطابق، يُطلب الالتقاط من الجسر. يعيد نتيجة أو null إن لا عودة.
 */
export async function completePaypalReturnIfAny() {
  const { parsePaypalReturn, parsePendingPayment } = await import("./online-payment.js");
  const ret = parsePaypalReturn(window.location.search);
  if (!ret) return null;
  let pending = null;
  try { pending = parsePendingPayment(sessionStorage.getItem(PENDING_PAYMENT_KEY)); } catch (_) {}
  // نظّف رموز PayPal من الرابط دائماً حتى لا تُعاد المحاولة عند التحديث
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("token");
    url.searchParams.delete("PayerID");
    window.history.replaceState({}, "", url.toString());
  } catch (_) {}
  if (!pending || pending.paypalOrderId !== ret.paypalOrderId) {
    return { ok: false, unknown: true, message: "عدت من PayPal لكن لا محاولة دفع محفوظة لهذا الرابط؛ أكمل الدفع من «طلباتي» إن لم يُوسم طلبك مدفوعاً." };
  }
  return captureOnlinePayment(pending.kind, pending.orderId, ret.paypalOrderId);
}

/**
 * طلب إرسال فاتورة PDF لبريد العميل عبر الجسر: نوع ومعرّف فقط، والجسر
 * يتحقق من الملكية ويقرأ الطلب ويولّد ويرسل. الفشل لا يكسر الطلب أبداً.
 */
export async function requestInvoiceEmail(kind, id) {
  const { buildInvoiceEmailRequest, normalizeInvoiceEmailResult } = await import("./invoice-email.js");
  const payload = buildInvoiceEmailRequest(kind, id);
  if (!payload) return { ok: false, failed: true, deliveryStatus: "failed", skipped: true };
  try {
    const data = await bridgePost("/invoices/email", payload);
    return normalizeInvoiceEmailResult(data.invoice || data, true, 200);
  } catch (err) {
    return normalizeInvoiceEmailResult({ ok: false }, false, err?.status || 0);
  }
}

/* مناطق الشحن العامة: إعداد للعرض واقتباس خادمي؛ لا سعر من المتصفح. */
let shippingConfigCache = null;
let shippingConfigAt = 0;
let shippingConfigPromise = null;
export async function getShippingConfig() {
  if (shippingConfigCache && Date.now() - shippingConfigAt < CONFIG_TTL_MS) return shippingConfigCache;
  if (shippingConfigPromise) return shippingConfigPromise;
  shippingConfigPromise = (async () => {
    const res = await fetch(`${BRIDGE_BASE_URL}/shipping/config`, {
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      const err = new Error(data.message || `تعذر قراءة إعداد الشحن (${res.status}).`);
      err.status = res.status; err.code = data.code || ""; err.data = data;
      throw err;
    }
    shippingConfigCache = data;
    shippingConfigAt = Date.now();
    return data;
  })().finally(() => { shippingConfigPromise = null; });
  return shippingConfigPromise;
}

export function clearPendingPaymentSession() {
  try { sessionStorage.removeItem(PENDING_PAYMENT_KEY); } catch (_) {}
}

export async function quoteShipping({ country = "", region = "", city = "", items = [] } = {}) {
  const token = await getFreshIdToken().catch(() => null);
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BRIDGE_BASE_URL}/shipping/quote`, {
    method: "POST", headers,
    body: JSON.stringify({
      country, region, city,
      items: (items || []).map((i) => ({ id: i.id || i.bookId, qty: Math.max(1, Number(i.qty) || 1) }))
    }),
    signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.message || `تعذر حساب الشحن (${res.status}).`);
    err.status = res.status; err.code = data.code || ""; err.data = data;
    throw err;
  }
  return data;
}

/** حسم وصول المساعد خادمياً حسب جمهور المستخدم وسطحه (إخفاء كلي عن المحجوب). */
export async function fetchAssistantAccess(surface = "store") {
  const token = await getFreshIdToken().catch(() => null);
  const res = await fetch(`${BRIDGE_BASE_URL}/assistant/access?surface=${encodeURIComponent(surface)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store"
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error("assistant access");
  return data.allowed === true;
}
