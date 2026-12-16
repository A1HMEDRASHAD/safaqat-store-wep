/* رسائل تأكيد واتساب اليدوية — دوال نقية قابلة للاختبار بـ Node.
 * لا API ولا ربط واتساب: نبني نصاً جاهزاً ببيانات الطلب والفاتورة،
 * والعميل ينتقل لواتساب رقم الدار ويضغط الإرسال بنفسه. */

const clean = (v) => String(v ?? "").trim();

export function buildOrderWhatsAppText(order, { siteName, email = "", mapsUrl = "", money = (n) => String(n) } = {}) {
  const code = clean(order?.orderNumber || order?.id?.slice(0, 12)).replace(/^#/, "");
  const lines = [
    "السلام عليكم ورحمة الله وبركاته،",
    `أودّ تأكيد طلبي لدى ${clean(siteName) || "دار صفقات كتابية للنشر والتوزيع"}، وأرجو التفضّل بمراجعته وتجهيزه.`,
    "",
    `رقم الفاتورة: ${code}`,
    `الاسم: ${clean(order?.customer?.name) || "—"}`,
    `رقم الجوال: ${clean(order?.customer?.phone) || "—"}`
  ];
  if (clean(email)) lines.push(`البريد المسجل: ${clean(email)}`);
  lines.push(`عنوان التوصيل: ${clean(order?.location?.address || order?.customer?.address) || "—"}`);
  if (clean(mapsUrl)) lines.push(`الموقع على الخريطة: ${clean(mapsUrl)}`);
  lines.push("", "بنود الطلب:");
  (order?.items || []).forEach((it, idx) => {
    const qty = Number(it.qty || 1);
    lines.push(`${idx + 1}. ${clean(it.title)} × ${qty} — ${money((Number(it.unitPrice) || 0) * qty)}`);
  });
  lines.push("");
  if (Number(order?.subtotal) > 0) lines.push(`المجموع الفرعي: ${money(order.subtotal)}`);
  if (Number(order?.discount) > 0) {
    lines.push(`الخصم (${clean(order.couponCode) || "تلقائي"}): -${money(order.discount)}`);
  }
  lines.push(`الشحن: ${money(Number(order?.shipping) || 0)}`);
  lines.push(`الإجمالي المستحق عند الاستلام: ${money(order?.total || 0)}`);
  lines.push("", "فاتورتي محفوظة في حسابي بالموقع، وأشكركم حسن تعاونكم. بانتظار تأكيدكم الكريم.");
  return lines.join("\n");
}

export function buildSubscriptionWhatsAppText(ord, { siteName, money = (n) => String(n) } = {}) {
  const code = clean(ord?.ticketCode || ord?.id?.slice(0, 12)).replace(/^#/, "");
  const lines = [
    "السلام عليكم ورحمة الله وبركاته،",
    `أودّ تأكيد طلب اشتراكي لدى ${clean(siteName) || "دار صفقات كتابية للنشر والتوزيع"}، وأرجو التفضّل بمراجعة الحوالة وتفعيل الباقة.`,
    "",
    `رقم فاتورة الاشتراك: ${code}`,
    `الاسم: ${clean(ord?.customerName) || "—"}`,
    `رقم الجوال: ${clean(ord?.customerPhone) || "—"}`,
    `البريد المستفيد من التفعيل: ${clean(ord?.targetEmail) || "—"}`,
    `الباقة: ${clean(ord?.packageName) || "—"} (${Number(ord?.durationDays || 30)} يوماً، حتى ${Number(ord?.maxDevices || 5)} أجهزة)`,
    `وسيلة التحويل: ${clean(ord?.paymentMethodName) || "تحويل مباشر"}`,
    ord?.receiptUrl
      ? "إيصال التحويل: مرفوع في الموقع وجاهز لمراجعتكم."
      : "إيصال التحويل: لم يُرفع بعد، وأرجو إرشادي لإتمام التفعيل."
  ];
  if (Number(ord?.discount) > 0) {
    lines.push(`الخصم (${clean(ord.couponCode) || "تلقائي"}): -${money(ord.discount)}`);
  }
  lines.push(`المبلغ النهائي: ${money(ord?.total || 0)}`);
  lines.push("", "فاتورتي محفوظة في حسابي بالموقع، وأشكركم حسن تعاونكم. بانتظار تأكيدكم الكريم.");
  return lines.join("\n");
}
