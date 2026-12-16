/* عقد الدفع الإلكتروني مع الجسر — دوال نقية قابلة للاختبار بـ Node.
 *
 * خلف مفتاح payments.online (مطفأ افتراضياً). المزوّد المقترح PayPal بصفحته
 * المستضافة: لا SDK ولا مفاتيح ولا مبالغ في المتصفح إطلاقاً.
 *
 * التسلسل: يُحفظ الطلب أولاً في Firestore بحالة pending_payment، ثم يطلب
 * المتصفح من الجسر (POST /payments/create-session) إنشاء جلسة دفع مرسلاً
 * نوع الطلب ومعرّفه والمزوّد فقط مع توكن Firebase. الجسر يتحقق من ملكية
 * الطلب والبريد الموثّق ومن تفعيل المفتاح عنده، ويقرأ الإجمالي والعملة من
 * الطلب نفسه (لا يثق بأي مبلغ من العميل)، وينشئ طلب PayPal بمفاتيحه
 * السرية، ويعيد approvalUrl فقط. عودة العميل وإلغاؤه على مسارات الجسر
 * نفسه (return/cancel مضبوطة عنده بقائمة سماح)، والجسر وحده يلتقط الدفع
 * (capture) ويعلّم الطلب مدفوعاً — المتصفح لا يعلّم شيئاً مدفوعاً أبداً. */

export const ONLINE_PAYMENT_PROVIDER = "paypal";
export const ONLINE_PAYMENT_LABEL = "دفع إلكتروني (PayPal)";

const KINDS = new Set(["order", "subscription_order"]);

/** حمولة طلب إنشاء جلسة الدفع: نوع + معرّف + مزوّد فقط، بلا مبلغ ولا روابط عودة. */
export function buildOnlinePaymentRequest(kind, id) {
  const cleanKind = String(kind || "").trim();
  const cleanId = String(id || "").trim();
  if (!KINDS.has(cleanKind) || !cleanId || cleanId.length > 128) return null;
  return { kind: cleanKind, id: cleanId, provider: ONLINE_PAYMENT_PROVIDER };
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
