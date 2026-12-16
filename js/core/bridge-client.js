import { getFreshIdToken } from "./firebase-client.js";

export const BRIDGE_BASE_URL = "https://safaqat-bridge.a1hmedrashad.workers.dev";

async function postFile(file, folder) {
  const token = await getFreshIdToken();
  if (!token) throw new Error("سجّل دخولك الأول عشان تقدر ترفع الصورة.");

  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", folder);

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

export async function uploadAuthorMedia(file) {
  return await postFile(file, "public/avatars");
}

/**
 * رفع صورة إيصال التحويل البنكي للاشتراكات
 */
export async function uploadTransferReceipt(file) {
  try {
    return await postFile(file, "public/receipts");
  } catch (err) {
    // في حال لم يُضف مجلد receipts بعد في قائمة الجسر، يرفع بأمان إلى مجلد الصور العام
    if (err.status === 400 || err.status === 403) {
      return await postFile(file, "public/avatars");
    }
    throw err;
  }
}

/**
 * طلب إرسال فاتورة PDF لبريد العميل عبر الجسر (مفعّل افتراضياً عند التأكيد).
 * يُرسل النوع والمعرّف فقط؛ الجسر يتحقق من الملكية والبريد الموثّق ويقرأ
 * الطلب وبيانات التسجيل ويولّد PDF ويرسله. الفشل لا يكسر الطلب أبداً.
 */
/**
 * إنشاء جلسة دفع إلكتروني عبر الجسر (خلف مفتاح payments.online).
 * يُرسل النوع والمعرّف والمزوّد فقط — لا مبلغ ولا مفاتيح ولا روابط عودة من
 * المتصفح. الجسر يتحقق من الملكية والبريد الموثّق والمفتاح، ويقرأ الإجمالي
 * من الطلب في Firestore، وينشئ طلب PayPal بمفاتيحه، ويعيد approvalUrl.
 * يُرفض أي رابط موافقة خارج paypal.com. يرمي عند الفشل ليبقى الطلب محفوظاً
 * بحالة pending_payment وقابلاً لإكمال الدفع لاحقاً من «طلباتي».
 */
export async function createOnlinePaymentSession(kind, id) {
  const { buildOnlinePaymentRequest, isAllowedApprovalUrl } = await import("./online-payment.js");
  const payload = buildOnlinePaymentRequest(kind, id);
  if (!payload) throw new Error("طلب الدفع غير صالح.");
  const token = await getFreshIdToken().catch(() => null);
  if (!token) throw new Error("سجّل دخولك بحساب موثّق لإتمام الدفع الإلكتروني.");
  const res = await fetch(`${BRIDGE_BASE_URL}/payments/create-session`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false || !isAllowedApprovalUrl(data.approvalUrl)) {
    throw new Error(data.message || "تعذر بدء الدفع الإلكتروني حالياً، طلبك محفوظ ويمكنك إكمال الدفع لاحقاً.");
  }
  return { approvalUrl: data.approvalUrl };
}

export async function requestInvoiceEmail(kind, id) {
  const { buildInvoiceEmailRequest, normalizeInvoiceEmailResult } = await import("./invoice-email.js");
  const payload = buildInvoiceEmailRequest(kind, id);
  if (!payload) return { ok: false, failed: true, deliveryStatus: "failed", skipped: true };
  const token = await getFreshIdToken().catch(() => null);
  if (!token) return { ok: false, failed: true, deliveryStatus: "failed", skipped: true };
  try {
    const res = await fetch(`${BRIDGE_BASE_URL}/invoice-email`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined
    });
    const data = await res.json().catch(() => ({}));
    return normalizeInvoiceEmailResult(data, res.ok, res.status);
  } catch {
    return { ok: false, failed: true, deliveryStatus: "failed" };
  }
}
