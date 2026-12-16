/* عقد فاتورة البريد مع الجسر — دوال نقية قابلة للاختبار بـ Node.
 *
 * الأمان: المتصفح لا يرسل بريداً ولا مبالغ ولا PDF. يرسل نوع الطلب ومعرّفه
 * فقط مع توكن Firebase، والجسر (POST /invoice-email) يتحقق أن الطلب لصاحب
 * التوكن وبريده موثّق، ثم يقرأ الطلب وبيانات تسجيل العميل من Firestore،
 * ويولّد PDF مؤسسياً ويرسله لبريد العميل المسجل. أي حقل إضافي من العميل
 * يجب أن يتجاهله الجسر. إرسال الفاتورة مفعّل افتراضياً عند تأكيد الطلب
 * داخل الموقع؛ العميل لا يؤكد عبر واتساب ولا يدخل واتساب الدار. */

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

/** نص شاشة النجاح المؤسسي بحسب نتيجة إرسال الفاتورة الفعلية. */
export function invoiceEmailOutcomeText(result, subject = "طلبك") {
  const tail = `قد تتواصل معك الدار عبر واتساب عند الحاجة، وستصلك تحديثات ${subject} عبر البريد الإلكتروني. لا حاجة لأي تأكيد إضافي منك عبر واتساب.`;
  if (result?.sent) {
    return `أُرسلت فاتورتك الرسمية إلى بريدك المسجل. ${tail}`;
  }
  if (result?.queued) {
    return `صدرت فاتورتك الرسمية وهي في طابور الإرسال إلى بريدك المسجل وستصلك قريباً. ${tail}`;
  }
  if (result?.requested || result?.ok) {
    return `صدرت فاتورتك الرسمية وطُلب إرسالها إلى بريدك المسجل وستصلك قريباً. ${tail}`;
  }
  return `صدرت فاتورتك الرسمية وحُفظ ${subject}، لكن تعذّر تأكيد إرسال نسخة الفاتورة إلى بريدك الآن؛ يمكنك حفظ نسختك PDF من هنا. ${tail}`;
}
