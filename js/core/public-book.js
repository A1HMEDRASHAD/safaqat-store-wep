/**
 * حدود البيانات العامة للكتاب والمؤلف في المتجر.
 *
 * الحقول الخاصة (مفتاح/رابط النسخة الرقمية وبريد المؤلف) تعيش في
 * books_private ولا تدخل حالة المتجر العامة أبداً: كل مسار جلب كتب
 * (Firestore، كتالوج الجسر، كاش الإقلاع، صفحة المؤلف) يمر من هنا.
 * وجود نسخة رقمية لا يثبت إلا بـhasEbook/hasDigitalCopy الصريحين من الجسر؛ availability وحده قصد تنسيق لا دليل رفع ملف،
 * وشارة التوثيق صارمة: isVerified===true من الكنترول وبريد مرتبط
 * (linkedEmail) معاً، لا من بريد محفوظ على وثيقة الكتاب.
 */

export const PRIVATE_BOOK_FIELDS = ["ebookKey", "ebookUrl", "authorEmail"];

function deriveHasEbook(data) {
  if (typeof data.hasEbook === "boolean") return data.hasEbook;
  if (typeof data.hasDigitalCopy === "boolean") return data.hasDigitalCopy;
  return false;
}

export const READING_FILE_MISSING_LABEL =
  "غير متاح للقراءة حالياً — متاح للاستعراض والمناقشة";

/** تنسيق إلكتروني/مزدوج بلا ملف قراءة مرفوع بعد: بيانات ومناقشة فقط. */
export function isReadingFileMissing(book) {
  return Boolean(book) && book.availability !== "paper_only" && book.hasEbook !== true;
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
  const book = {
    ...safeFields,
    id,
    hasEbook,
    hasDigitalCopy: hasEbook
  };
  // علم توثيق الكتاب لا يُصدَّق إلا بشرطيه معاً؛ كاش/كتالوج قديم بعلم
  // واحد فقط يسقط إلى غير موثّق (fail-closed) حتى يحدّثه الجسر.
  if ("authorVerified" in data || "authorHasLinkedEmail" in data) {
    book.authorHasLinkedEmail = data.authorHasLinkedEmail === true;
    book.authorVerified =
      data.authorVerified === true && book.authorHasLinkedEmail;
  }
  return book;
}

/**
 * شارة التوثيق الصارمة الوحيدة: موثّق من الكنترول (isVerified===true)
 * وبريده مضاف (linkedEmail غير فارغ) معاً. أي شرط ناقص = لا شارة أبداً.
 * hasLinkedEmail علم منطقي مشتق عند التطبيع/من الجسر يحفظ إثبات وجود
 * البريد في الكاش والكتالوج دون كشف قيمته؛ لا يكفي وحده ولا isVerified وحده.
 */
export function isStrictlyVerifiedAuthor(author) {
  if (!author || typeof author !== "object") return false;
  const hasLinkedEmail =
    String(author.linkedEmail || "").trim() !== "" ||
    author.hasLinkedEmail === true;
  return author.isVerified === true && hasLinkedEmail;
}

/**
 * تطبيع سجل مؤلف عند دخوله الحالة: isVerified يصبح نتيجة الشرطين معاً،
 * وhasLinkedEmail يثبت وجود البريد دون قيمته. linkedEmail يبقى في الذاكرة
 * فقط لمطابقة حساب المؤلف المسجل وتعليقاته، ويُحذف من الكاش.
 */
export function normalizePublicAuthor(author) {
  if (!author || typeof author !== "object") return author;
  const hasLinkedEmail =
    String(author.linkedEmail || "").trim() !== "" ||
    author.hasLinkedEmail === true;
  return {
    ...author,
    hasLinkedEmail,
    isVerified: author.isVerified === true && hasLinkedEmail
  };
}

/** نسخة المؤلف الصالحة للتخزين المحلي: بلا قيمة linkedEmail إطلاقاً. */
export function authorForPublicCache(author) {
  if (!author || typeof author !== "object") return author;
  const { linkedEmail: _linkedEmail, ...safe } = normalizePublicAuthor(author);
  return safe;
}
