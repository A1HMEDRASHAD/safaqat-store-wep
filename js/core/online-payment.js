/* عقد الدفع الإلكتروني مع الجسر — دوال نقية قابلة للاختبار بـ Node.
 *
 * خلف مفتاح payments.online (مطفأ افتراضياً). المزوّد المقترح PayPal بصفحته
 * المستضافة: لا SDK ولا مفاتيح ولا مبالغ في المتصفح إطلاقاً.
 *
 * التسلسل: يُنشأ الطلب أولاً عبر الجسر مسعّراً خادمياً بحالة
 * pending_payment، ثم يطلب المتصفح من الجسر
 * (POST /payments/paypal/create) إنشاء طلب PayPal مرسلاً نوع الطلب
 * ومعرّفه فقط مع توكن Firebase. الجسر يتحقق من ملكية الطلب والبريد
 * الموثّق ومن تفعيل المفتاح عنده، ويقرأ الإجمالي من وثيقة الطلب نفسه
 * (لا يثق بأي مبلغ من العميل) ويحوّله بسعر بيئته، وينشئ طلب PayPal
 * بمفاتيحه السرية ويعيد approveUrl. عند عودة العميل من PayPal
 * (?token=...&PayerID=...) يطلب المتصفح من الجسر الالتقاط
 * (POST /payments/paypal/capture) بمعرّفات فقط، والجسر وحده يطابق
 * المبلغ/العملة/الربط ويلتقط ويعلّم الطلب مدفوعاً — المتصفح لا يعلّم
 * شيئاً مدفوعاً أبداً. */

export const ONLINE_PAYMENT_PROVIDER = "paypal";
export const ONLINE_PAYMENT_LABEL = "دفع إلكتروني (PayPal)";

const KIND_MAP = { order: "order", subscription: "subscription", subscription_order: "subscription" };

/** حمولة إنشاء/التقاط الدفع للجسر: نوع + معرّف طلب فقط، بلا مبلغ ولا روابط عودة. */
export function buildOnlinePaymentRequest(kind, id, paypalOrderId = "") {
  const cleanKind = KIND_MAP[String(kind || "").trim()];
  const cleanId = String(id || "").trim();
  if (!cleanKind || !cleanId || cleanId.length > 128) return null;
  const payload = { kind: cleanKind, orderId: cleanId };
  const pp = String(paypalOrderId || "").trim();
  if (pp) payload.paypalOrderId = pp.slice(0, 128);
  return payload;
}

/** عودة PayPal: ?token=PAYPAL_ORDER_ID&PayerID=... — معرّفات فقط. */
export function parsePaypalReturn(search) {
  try {
    const params = new URLSearchParams(String(search || ""));
    const token = String(params.get("token") || "").trim();
    const payerId = String(params.get("PayerID") || "").trim();
    if (!token || !payerId || token.length > 128) return null;
    return { paypalOrderId: token, payerId };
  } catch {
    return null;
  }
}

/** محاولة دفع معلّقة تُحفظ محلياً قبل التحويل لPayPal لتُستكمل عند العودة. */
export function serializePendingPayment(kind, orderId, paypalOrderId) {
  const req = buildOnlinePaymentRequest(kind, orderId, paypalOrderId);
  return req ? JSON.stringify(req) : "";
}

export function parsePendingPayment(raw) {
  try {
    const data = JSON.parse(String(raw || ""));
    return buildOnlinePaymentRequest(data?.kind, data?.orderId, data?.paypalOrderId);
  } catch {
    return null;
  }
}

/**
 * رابط موافقة PayPal المقبول للتحويل: https على paypal.com أو نطاق فرعي منه
 * فقط (يشمل sandbox.paypal.com للتجربة). أي رابط آخر من الجسر يُرفض حتى لا
 * يتحول المتجر لمنصة تحويل مفتوح لو اخترق ردّ ما.
 */
export function isAllowedApprovalUrl(raw) {
  try {
    const url = new URL(String(raw || ""));
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    return url.hostname === "paypal.com" || url.hostname.endsWith(".paypal.com");
  } catch {
    return false;
  }
}

/**
 * أهلية الدفع الإلكتروني لحظة الإرسال: المفتاح مفعّل + حساب ببريد موثّق
 * (لا شراء كضيف أبداً) + إجمالي موجب (طلب مجاني بالكوبون لا يمرّ بالدفع).
 */
export function canPayOnline({ onlineOn, user, total } = {}) {
  return onlineOn === true
    && !!user
    && user.emailVerified !== false
    && Number(total) > 0;
}

/**
 * خيار الدفع الإلكتروني كحبة اختيار بجانب الخيار القائم (عند الاستلام /
 * التحويل البنكي). يعود بفراغ كامل والمفتاح مطفأ: لا يظهر شيء ولا يتغير
 * المسار القائم. الخيار القائم يبقى هو المحدد افتراضياً في الواجهتين.
 */
export function onlinePaymentChoiceHtml({ onlineOn, inputName } = {}) {
  if (onlineOn !== true) return "";
  const name = /^[a-z][a-z0-9-]*$/i.test(String(inputName || "")) ? String(inputName) : "pay-mode";
  return `
    <label class="pill-btn" data-pay-online-label style="cursor:pointer;">
      <input type="radio" name="${name}" value="online" style="display:none;" />
      <i data-lucide="credit-card"></i>
      <span>${ONLINE_PAYMENT_LABEL}</span>
    </label>`;
}
