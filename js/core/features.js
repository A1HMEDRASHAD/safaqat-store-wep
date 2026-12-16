/* مفاتيح ميزات المتجر — دوال نقية بلا DOM/Firebase، قابلة للاختبار بـ Node.
 * المصدر: وثيقة settings/features في Firestore، يبدّلها الكنترول (developer).
 * الشكل المقبول: { flags: { "contracts.tab": { on: true } } }
 * أو اختصاراً { flags: { "contracts.tab": true } }.
 * كل ميزة كبيرة/جديدة مطفأة افتراضياً؛ الأقسام القائمة تعمل بتوافق رجعي
 * مع settings.visibility وsiteSubscriptionSalesEnabled حتى تُهاجَر. */

export const FEATURE_CATALOG = [
  { key: "contracts.tab", label: "تبويبة تعاقدات الدار داخل الفعاليات", scope: "public", defaultOn: false, major: true },
  { key: "contracts.home_strip", label: "شريط أحدث التعاقدات في الرئيسية", scope: "public", defaultOn: false, major: true },
  { key: "assistant.mai", label: "المساعدة مي/راوي (فقاعة ونافذة وصفحة كاملة، تنفيذ مباشر داخل المتجر)", scope: "public", defaultOn: true, major: true },
  { key: "assistant.quotes", label: "المقولات المتداولة كل دقيقتين (هيرو الرئيسية وشريط بقية الصفحات)", scope: "public", defaultOn: true, major: true },
  { key: "design.glass_v2", label: "اللوك الزجاجي الجديد (إطارات شفافة وبطاقات زجاجية)", scope: "public", defaultOn: false, major: true },
  { key: "orders.invoice_email", label: "إرسال فاتورة PDF آلياً لبريد العميل عبر الجسر", scope: "public", defaultOn: false, major: true },
  { key: "payments.online", label: "الدفع الإلكتروني (PayPal مقترحاً) بجانب الدفع عند الاستلام والتحويل البنكي", scope: "public", defaultOn: false, major: true },
  { key: "store.subscriptions", label: "بيع اشتراكات تطبيق صاد", scope: "public", defaultOn: true, legacy: "siteSubscriptionSalesEnabled" },
  { key: "store.section.paperBooks", label: "قسم الكتب الورقية", scope: "public", defaultOn: true, legacyVisibility: "paperBooks" },
  { key: "store.section.ebooks", label: "قسم الكتب الإلكترونية", scope: "public", defaultOn: true, legacyVisibility: "ebooks" },
  { key: "store.section.accessories", label: "قسم الإكسسوارات", scope: "public", defaultOn: true, legacyVisibility: "accessories" },
  { key: "store.section.authors", label: "قسم المؤلفين", scope: "public", defaultOn: true, legacyVisibility: "authors" },
  { key: "store.section.authorSnippets", label: "مقتطفات المؤلفين", scope: "public", defaultOn: true, legacyVisibility: "authorSnippets" },
  { key: "store.section.offers", label: "قسم العروض والباكجات", scope: "public", defaultOn: true, legacyVisibility: "offers" },
  { key: "store.section.events", label: "قسم المعارض والفعاليات", scope: "public", defaultOn: true, legacyVisibility: "events" },
  { key: "store.section.distribution", label: "قسم نقاط التوزيع", scope: "public", defaultOn: true, legacyVisibility: "distribution" },
  { key: "store.section.reviews", label: "تقييمات القراء", scope: "public", defaultOn: true, legacyVisibility: "reviews" }
];

const CATALOG_BY_KEY = new Map(FEATURE_CATALOG.map((f) => [f.key, f]));

/** تطبيع وثيقة settings/features إلى خريطة {key: boolean} للمفاتيح المعروفة فقط. */
export function normalizeFeatures(docData) {
  const out = {};
  const flags = docData && typeof docData === "object" ? docData.flags : null;
  if (!flags || typeof flags !== "object") return out;
  for (const [key, value] of Object.entries(flags)) {
    if (!CATALOG_BY_KEY.has(key)) continue;
    if (typeof value === "boolean") out[key] = value;
    else if (value && typeof value === "object" && typeof value.on === "boolean") out[key] = value.on;
  }
  return out;
}

/**
 * حالة مفتاح: قيمة settings/features إن وُجدت، وإلا التوافق الرجعي
 * (visibility/siteSubscriptionSalesEnabled)، وإلا الافتراضي من السجل.
 * مفتاح غير معروف = مطفأ (فشل آمن).
 */
export function isFeatureOn(flags, key, settings = {}) {
  const meta = CATALOG_BY_KEY.get(key);
  if (!meta) return false;
  if (flags && typeof flags[key] === "boolean") return flags[key];
  if (meta.legacyVisibility && settings.visibility) {
    return settings.visibility[meta.legacyVisibility] !== false;
  }
  if (meta.legacy) return settings[meta.legacy] !== false;
  return meta.defaultOn === true;
}
