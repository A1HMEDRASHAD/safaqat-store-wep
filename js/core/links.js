/* روابط داخلية حقيقية قابلة للزحف والمشاركة ولوحة المفاتيح، بلا كسر SPA:
 * نفس مسارات ?p= الحالية، لكنها <a href> فعلية في البطاقات بدل نقر JS فقط.
 * دوال نقية قابلة للاختبار بـ Node. */

/** الأصل الرسمي الوحيد للمتجر (بلا www) — كل canonical وog:url والروابط المطلقة عليه. */
export const SITE_ORIGIN = "https://safaqatkitabiya.com";

/* بارامترات تتبع لا تدخل canonical أبداً (utm_* بأي لاحقة + معرّفات منصات معروفة). */
const TRACKING_PARAMS = new Set([
  "fbclid", "gclid", "dclid", "gbraid", "wbraid", "msclkid", "twclid",
  "igshid", "mc_cid", "mc_eid", "_ga", "_gl", "yclid"
]);

/**
 * تطبيع أي رابط متجر (www أو الأصل أو نسبي أو http) إلى الأصل الرسمي بلا www:
 * يحفظ المسار وبارامترات المحتوى (p/id/…)، ويسقط بارامترات التتبع والهاش.
 * مدخل غير صالح أو غير http(s) يعود للرئيسية على الأصل الرسمي (فشل آمن للـSEO).
 */
export function normalizeSiteUrl(input, base = `${SITE_ORIGIN}/`) {
  let parsed;
  try {
    parsed = new URL(String(input ?? ""), base);
  } catch {
    return `${SITE_ORIGIN}/`;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return `${SITE_ORIGIN}/`;
  }
  const out = new URL(SITE_ORIGIN);
  out.pathname = parsed.pathname.replace(/\/index\.html$/i, "/") || "/";
  for (const [key, value] of parsed.searchParams) {
    const k = key.toLowerCase();
    if (k.startsWith("utm_") || TRACKING_PARAMS.has(k)) continue;
    out.searchParams.append(key, value);
  }
  return out.href;
}

export function pageHref(page, id = "") {
  const p = String(page || "home").trim();
  if (!p || p === "home") return "./";
  const base = `?p=${encodeURIComponent(p)}`;
  return id ? `${base}&id=${encodeURIComponent(id)}` : base;
}

export const bookHref = (id) => pageHref("book", id);

/** صفحة منتج خادمية من الجسر (OG/JSON-LD جاهزة للزاحف والمشاركة، وcanonicalها
 * يعود لصفحة المتجر). تُستخدم حيث النقر العادي مُعترض لتنقّل SPA (بطاقات
 * الكتب) وفي رابط المشاركة؛ الروابط غير المعترضة تبقى على bookHref. */
export const API_ORIGIN = "https://api.safaqatkitabiya.com";
export const serverBookHref = (id) => `${API_ORIGIN}/book/${encodeURIComponent(id)}`;
export const authorHref = (id) => pageHref("author", id);

/** تطبيع معرّفات باكج تلقائي من مصفوفة أو نص مفصول بفواصل: ترتيب ثابت،
 * بلا فراغات أو تكرار، حتى يبقى رابط المشاركة ثابتاً لنفس التشكيلة. */
export function parseBundleIds(ids) {
  const raw = Array.isArray(ids) ? ids.join(",") : String(ids || "");
  return [...new Set(raw.split(",").map((id) => id.trim()).filter(Boolean))];
}

/** رابط مشاركة خادمي ثابت لباكج تلقائي: المعرّفات مفصولة بنقطة كما في الجسر. */
export const serverAutoBundleHref = (ids) =>
  `${API_ORIGIN}/bundle/auto/${parseBundleIds(ids).map((id) => encodeURIComponent(id)).join(".")}`;

/** رابط مشاركة خادمي ثابت لباكج مخزّن في العروض. */
export const serverBundleHref = (id) => `${API_ORIGIN}/bundle/${encodeURIComponent(id)}`;

/** فتح نفس الباكج التلقائي داخل SPA (المعرّفات مفصولة بفاصلة في الاستعلام). */
export const autoBundlePageHref = (ids) =>
  `?p=bundle&ids=${parseBundleIds(ids).map((id) => encodeURIComponent(id)).join(",")}`;

/** فتح باكج مخزّن داخل SPA. */
export const storedBundlePageHref = (id) => pageHref("bundle", id);
export const contractHref = (id) => pageHref("contract", id);
export const contractsHref = () => pageHref("contracts");
export const eventsHref = () => pageHref("events");

/** روابط الواجهات الشقيقة الثابتة (ترابط المتجر/app/الكنترول/البريد الرسمي). */
export const SISTER_LINKS = {
  app: "https://app.safaqatkitabiya.com/",
  kontrol: "https://kontrol.safaqatkitabiya.com/",
  email: "info@safaqatkitabiya.com"
};
