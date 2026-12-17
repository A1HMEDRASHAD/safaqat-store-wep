/**
 * حدود البيانات العامة للكتاب والمؤلف في المتجر.
 *
 * الحقول الخاصة (مفتاح/رابط النسخة الرقمية وبريد المؤلف) تعيش في
 * books_private ولا تدخل حالة المتجر العامة أبداً: كل مسار جلب كتب
 * (Firestore، كتالوج الجسر، كاش الإقلاع، صفحة المؤلف) يمر من هنا.
 * وجود نسخة رقمية يُشتق من hasEbook الصريح أو availability فقط،
 * وشارة التوثيق من authorId وبيانات authors (isVerified)، لا من بريد
 * محفوظ على وثيقة الكتاب.
 */

export const PRIVATE_BOOK_FIELDS = ["ebookKey", "ebookUrl", "authorEmail"];

function deriveHasEbook(data) {
  if (typeof data.hasEbook === "boolean") return data.hasEbook;
  if (typeof data.availability === "string" && data.availability) {
    return data.availability !== "paper_only";
  }
  if (typeof data.hasDigitalCopy === "boolean") return data.hasDigitalCopy;
  return false;
}

/**
 * تنقية كتاب عام: يقبل لقطة وثيقة Firestore أو كائناً عادياً،
 * ويعيد نسخة بلا أي حقل خاص مع hasEbook/hasDigitalCopy مشتقين.
 */
export function sanitizePublicBook(input) {
  const data = input && typeof input.data === "function" ? input.data() : input || {};
  const id = (input && input.id) || data.id;
  const {
    ebookKey: _ebookKey,
    ebookUrl: _ebookUrl,
    authorEmail: _authorEmail,
    ...safeFields
  } = data;
  const hasEbook = deriveHasEbook(data);
  return {
    ...safeFields,
    id,
    hasEbook,
    hasDigitalCopy: hasEbook
  };
}

/**
 * تطبيع سجل مؤلف عند دخوله الحالة: التوثيق قيمة منطقية واحدة
 * (isVerified أو وجود بريد مرتبط)، فلا تعتمد الواجهة على قيمة البريد.
 * linkedEmail يبقى في الذاكرة فقط لمطابقة حساب المؤلف المسجل وتعليقاته.
 */
export function normalizePublicAuthor(author) {
  if (!author || typeof author !== "object") return author;
  return {
    ...author,
    isVerified: Boolean(author.isVerified || author.linkedEmail)
  };
}

/** نسخة المؤلف الصالحة للتخزين المحلي: بلا قيمة linkedEmail إطلاقاً. */
export function authorForPublicCache(author) {
  if (!author || typeof author !== "object") return author;
  const { linkedEmail: _linkedEmail, ...safe } = normalizePublicAuthor(author);
  return safe;
}
