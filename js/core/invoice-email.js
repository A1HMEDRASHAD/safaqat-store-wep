/* عقد فاتورة البريد مع الجسر — دوال نقية قابلة للاختبار بـ Node.
 *
 * الأمان: المتصفح لا يرسل بريداً ولا مبالغ ولا PDF. يرسل نوع الطلب ومعرّفه
 * فقط مع توكن Firebase، والجسر (POST /invoice-email) يتحقق أن الطلب لصاحب
 * التوكن وبريده موثّق، ثم يقرأ الطلب وبيانات تسجيل العميل من Firestore،
 * ويولّد PDF مؤسسياً ويرسله لبريد العميل المسجل. أي حقل إضافي من العميل
 * يجب أن يتجاهله الجسر. الإرسال خلف مفتاح orders.invoice_email (مطفأ
 * افتراضياً) حتى يجهز مسار الجسر ومزوّد البريد. */

const KINDS = new Set(["order", "subscription_order"]);

export function buildInvoiceEmailRequest(kind, id) {
  const cleanKind = String(kind || "").trim();
  const cleanId = String(id || "").trim();
  if (!KINDS.has(cleanKind) || !cleanId || cleanId.length > 128) return null;
  return { kind: cleanKind, id: cleanId };
}

/** نص مؤسسي مرجعي يطابقه الجسر عند توليد الرسالة (لا يُرسل من المتصفح). */
export function invoiceEmailText({ siteName, customerName, invoiceCode, totalText }) {
  const site = String(siteName || "دار صفقات كتابية للنشر والتوزيع");
  return {
    subject: `فاتورتك الرسمية ${invoiceCode || ""} — ${site}`.trim(),
    body: [
      `الأستاذ/ة ${customerName || "عميلنا العزيز"}،`,
      `تحية طيبة من ${site}.`,
      `نرفق لكم فاتورتكم الرسمية رقم ${invoiceCode || "—"}${totalText ? ` بقيمة إجمالية ${totalText}` : ""}، والصادرة بناءً على بيانات تسجيلكم لدينا.`,
      "يمكنكم متابعة حالة طلبكم من قسم «طلباتي» داخل حسابكم في المتجر، ولأي استفسار راسلونا على info@safaqatkitabiya.com.",
      `مع خالص الشكر لثقتكم،\nإدارة ${site}`
    ].join("\n\n")
  };
}
