/* مفاتيح ميزات المتجر — دوال نقية بلا DOM/Firebase، قابلة للاختبار بـ Node.
 * المصدر الوحيد: ميزات الكنترول المحفوظة في R2 الجسر وتُقرأ عند الإقلاع
 * من GET https://api.safaqatkitabiya.com/features (لا Firestore مباشرة)،
 * فتنعكس إخفاءات الكنترول فوراً. الشكل: { ok:true, flags:{key:boolean} }
 * ويُقبل أيضاً { flags: { "contracts.tab": { on: true } } }.
 * كل المفاتيح العامة الواردة من الجسر تُحفظ كما هي (لا تُسقط مفاتيح
 * خارج السجل)، والافتراضيات هنا احتياط عند تعذّر الوصول للجسر فقط،
 * مع توافق رجعي settings.visibility/siteSubscriptionSalesEnabled. */

export const FEATURE_CATALOG = [
  { key: "contracts.tab", label: "تبويبة تعاقدات الدار داخل الفعاليات", scope: "public", defaultOn: true, major: true },
  { key: "contracts.home_strip", label: "شريط أحدث التعاقدات في الرئيسية", scope: "public", defaultOn: false, major: true },
  { key: "assistant.mai", label: "المساعدة مي/راوي (صورة في الشريط ومحادثة داخل الموقع، تنفيذ مباشر داخل المتجر)", scope: "public", defaultOn: true, major: true },
  { key: "assistant.audience.public", label: "المساعد للعامة", scope: "public", defaultOn: true },
  { key: "assistant.audience.accounts", label: "المساعد للحسابات", scope: "public", defaultOn: true },
  { key: "assistant.audience.authors", label: "المساعد للمؤلفين", scope: "public", defaultOn: true },
  { key: "assistant.audience.employees", label: "المساعد للموظفين", scope: "public", defaultOn: true },
  { key: "assistant.surface.store", label: "المساعد في المتجر", scope: "public", defaultOn: true },
  { key: "assistant.surface.app", label: "المساعد في التطبيق", scope: "public", defaultOn: true },
  { key: "assistant.surface.landing", label: "المساعد في الهبوط", scope: "public", defaultOn: true },
  { key: "assistant.quotes", label: "المقولات المتداولة كل دقيقتين (هيرو الرئيسية وشريط بقية الصفحات)", scope: "public", defaultOn: true, major: true },
  { key: "design.glass_v2", label: "اللوك الزجاجي الجديد (إطارات شفافة وبطاقات زجاجية)", scope: "public", defaultOn: false, major: true },
  { key: "orders.invoice_email", label: "إرسال فاتورة PDF آلياً لبريد العميل عبر الجسر", scope: "public", defaultOn: true, major: true },
  { key: "payments.online", label: "الدفع الإلكتروني (PayPal مقترحاً) بجانب الدفع عند الاستلام والتحويل البنكي", scope: "public", defaultOn: false, major: true },
  { key: "store.subscriptions", label: "بيع اشتراكات تطبيق SAAD", scope: "public", defaultOn: true, legacy: "siteSubscriptionSalesEnabled" },
  { key: "store.section.paperBooks", label: "قسم الكتب الورقية", scope: "public", defaultOn: true, legacyVisibility: "paperBooks" },
  { key: "store.section.ebooks", label: "قسم الكتب الإلكترونية", scope: "public", defaultOn: true, legacyVisibility: "ebooks" },
  { key: "store.section.accessories", label: "قسم الإكسسوارات", scope: "public", defaultOn: true, legacyVisibility: "accessories" },
  { key: "store.section.authors", label: "قسم المؤلفين", scope: "public", defaultOn: true, legacyVisibility: "authors" },
  { key: "store.section.authorSnippets", label: "مقتطفات المؤلفين", scope: "public", defaultOn: true, legacyVisibility: "authorSnippets" },
  { key: "store.section.offers", label: "قسم العروض والباكجات", scope: "public", defaultOn: true, legacyVisibility: "offers" },
  { key: "store.section.events", label: "قسم المعارض والفعاليات", scope: "public", defaultOn: true, legacyVisibility: "events" },
  { key: "store.section.distribution", label: "قسم نقاط التوزيع", scope: "public", defaultOn: true, legacyVisibility: "distribution" },
  { key: "store.section.reviews", label: "تقييمات القراء", scope: "public", defaultOn: true, legacyVisibility: "reviews" },
  { key: "store.section.podcast", label: "قسم البودكاست", scope: "public", defaultOn: true },
  { key: "store.checkout", label: "إتمام الشراء في المتجر", scope: "public", defaultOn: true },
  { key: "store.guest_checkout", label: "الشراء كضيف دون حساب", scope: "public", defaultOn: false },
  { key: "payments.cod", label: "الدفع عند الاستلام", scope: "public", defaultOn: true },
  { key: "store.invoice_email", label: "فاتورة PDF لبريد العميل (مفتاح الكنترول)", scope: "public", defaultOn: true },
  { key: "seo.sitemap", label: "خريطة الموقع لمحركات البحث", scope: "public", defaultOn: true },
  { key: "app.landing", label: "صفحة هبوط تطبيق SAAD", scope: "public", defaultOn: true }
];

/* أسماء بديلة: كود المتجر يستخدم orders.invoice_email والكنترول store.invoice_email */
const FEATURE_ALIASES = {
  "orders.invoice_email": "store.invoice_email",
  "store.invoice_email": "orders.invoice_email"
};

const CATALOG_BY_KEY = new Map(FEATURE_CATALOG.map((f) => [f.key, f]));

/** تطبيع رد GET /features إلى خريطة {key: boolean} لكل المفاتيح العامة الواردة. */
export function normalizeFeatures(docData) {
  const out = {};
  const flags = docData && typeof docData === "object" ? docData.flags : null;
  if (!flags || typeof flags !== "object") return out;
  for (const [key, value] of Object.entries(flags)) {
    if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(key)) continue;
    if (typeof value === "boolean") out[key] = value;
    else if (value && typeof value === "object" && typeof value.on === "boolean") out[key] = value.on;
  }
  return out;
}

/**
 * حالة مفتاح: قيمة الجسر (R2) إن وُجدت — لأي مفتاح عام ولو خارج السجل —
 * وإلا الاسم البديل، وإلا التوافق الرجعي، وإلا الافتراضي من السجل.
 * مفتاح بلا قيمة وبلا سجل = مطفأ (فشل آمن).
 */
export function isFeatureOn(flags, key, settings = {}) {
  if (flags && typeof flags[key] === "boolean") return flags[key];
  const alias = FEATURE_ALIASES[key];
  if (alias && flags && typeof flags[alias] === "boolean") return flags[alias];
  const meta = CATALOG_BY_KEY.get(key) || (alias ? CATALOG_BY_KEY.get(alias) : null);
  if (!meta) return false;
  if (meta.legacyVisibility && settings.visibility) {
    return settings.visibility[meta.legacyVisibility] !== false;
  }
  if (meta.legacy) return settings[meta.legacy] !== false;
  return meta.defaultOn === true;
}
