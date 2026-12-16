/* عقد فاتورة البريد مع الجسر — دوال نقية قابلة للاختبار بـ Node.
 *
 * الأمان: المتصفح لا يرسل بريداً ولا مبالغ ولا PDF. يرسل نوع الطلب ومعرّفه
 * فقط مع توكن Firebase، والجسر (POST /invoices/email) يتحقق أن الطلب لصاحب
 * التوكن وبريده موثّق، ثم يقرأ الطلب وبيانات تسجيل العميل من Firestore،
 * ويولّد PDF مؤسسياً ويرسله لبريد العميل المسجل. أي حقل إضافي من العميل
 * يجب أن يتجاهله الجسر. إرسال الفاتورة مفعّل افتراضياً عند تأكيد الطلب
 * داخل الموقع، وتبقى محفوظة في حساب العميل وظاهرة عنده؛ وتأكيد واتساب
 * يدوي اختياري لتسريع المراجعة (لا API ولا ربط واتساب). */

const KIND_MAP = { order: "order", subscription: "subscription", subscription_order: "subscription" };

export function buildInvoiceEmailRequest(kind, id) {
  const cleanKind = KIND_MAP[String(kind || "").trim()];
  const cleanId = String(id || "").trim();
  if (!cleanKind || !cleanId || cleanId.length > 128) return null;
  return { kind: cleanKind, orderId: cleanId };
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

/**
 * تطبيع رد الجسر على طلب فاتورة البريد إلى نتيجة صادقة للعرض.
 * لا ندّعي «أُرسلت» إلا إذا قال الجسر sent صراحة؛ queued_provider
 * وأمثالها تعني أنها في الطابور، وأي فشل/رفض يبقى فشلاً معلناً.
 */
export function normalizeInvoiceEmailResult(data, httpOk = true, httpStatus = 0) {
  const raw = String(
    data?.status ?? data?.state ?? data?.deliveryStatus ?? data?.emailStatus ?? data?.result ?? ""
  ).trim().toLowerCase();
  const rejected = !httpOk || data?.ok === false;
  const sent = !rejected && ["sent", "delivered", "emailed"].includes(raw);
  const queued = !rejected && !sent && (raw.includes("queued") || raw.includes("pending") || raw === "accepted");
  const requested = !rejected && !sent && !queued && data?.ok === true;
  const failed = !sent && !queued && !requested;
  return {
    ok: !failed,
    httpStatus,
    deliveryStatus: raw || (sent ? "sent" : queued ? "queued" : requested ? "requested" : "failed"),
    sent,
    queued,
    requested,
    failed
  };
}

/** نص شاشة النجاح المؤسسي بحسب نتيجة إرسال الفاتورة الفعلية.
 * الفاتورة محفوظة في حساب العميل بالموقع دائماً، والتحديثات تنعكس
 * أساساً على الموقع/حسابه وتُرسل بريداً في الوقت نفسه؛ حتى لو انتهت
 * حصة البريد تبقى الفاتورة والتحديثات موجودة عنده في الموقع. */
export function invoiceEmailOutcomeText(result, subject = "طلبك", place = "طلباتي") {
  const saved = `فاتورتك المصممة محفوظة في حسابك بالموقع وظاهرة لديك في «${place}»`;
  const updates = `تحديثات ${subject} تنعكس أساساً على الموقع وحسابك، وتُرسل إلى بريدك في الوقت نفسه`;
  if (result?.sent) {
    return `أُرسلت فاتورتك الرسمية بكامل بياناتها إلى بريدك المسجل، و${saved}. ${updates}.`;
  }
  if (result?.queued) {
    return `صدرت فاتورتك الرسمية وهي في طابور الإرسال إلى بريدك المسجل وستصلك قريباً، و${saved}. ${updates}، وتبقى موجودة لديك في الموقع حتى لو تأخر البريد.`;
  }
  if (result?.requested || result?.ok) {
    return `صدرت فاتورتك الرسمية وطُلب إرسالها بكامل بياناتها إلى بريدك المسجل وستصلك قريباً، و${saved}. ${updates}.`;
  }
  return `صدرت فاتورتك الرسمية وحُفظ ${subject}، و${saved}، لكن تعذّر تأكيد إرسال نسخة الفاتورة إلى بريدك الآن. لا تقلق: ${updates}، وفاتورتك وتحديثاتك موجودة دائماً في الموقع حتى لو انتهت حصة البريد.`;
}
