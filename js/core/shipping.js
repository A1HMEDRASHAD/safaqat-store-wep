/* شحن المتجر: منطق نقي بلا DOM/Firebase — قابل للاختبار بـ Node.
 * الأسعار والمدة من الجسر فقط (GET /shipping/config وPOST /shipping/quote)؛
 * لا سعر يُخترع في المتصفح، والمنطقة غير المضبوطة/الممنوعة رسالتها واضحة. */

const str = (v) => String(v ?? "").trim();
const numOrNull = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function normalizeShippingZone(raw = {}) {
  return {
    id: str(raw.id), name: str(raw.name),
    country: str(raw.country), countryName: str(raw.countryName), region: str(raw.region), city: str(raw.city),
    price: numOrNull(raw.price),
    freeAbove: numOrNull(raw.freeAbove),
    etaDaysMin: numOrNull(raw.etaDaysMin), etaDaysMax: numOrNull(raw.etaDaysMax),
    enabled: raw.enabled === true, configured: raw.configured === true, blocked: raw.blocked === true,
    note: str(raw.note)
  };
}

/** إعداد عام من الجسر بأشكاله المحتملة؛ مناطق مفعّلة مضبوطة فقط للعرض. */
export function normalizeShippingConfig(data) {
  const rawZones = data?.zones || data?.shipping?.zones || data?.config?.zones || [];
  const zones = (Array.isArray(rawZones) ? rawZones : []).map(normalizeShippingZone);
  return {
    ok: data?.ok !== false,
    enabled: data?.enabled !== false && data?.shipping?.enabled !== false,
    zones,
    countries: [...new Set(zones.map((z) => z.country).filter(Boolean))]
  };
}

export function regionsFor(config, country) {
  return [...new Set((config?.zones || [])
    .filter((z) => z.country === country).map((z) => z.region).filter(Boolean))];
}

export function citiesFor(config, country, region) {
  return [...new Set((config?.zones || [])
    .filter((z) => z.country === country && (!region || z.region === region))
    .map((z) => z.city).filter(Boolean))];
}

export function etaText(min, max) {
  const a = numOrNull(min), b = numOrNull(max);
  if (a === null && b === null) return "";
  if (a !== null && b !== null) return a === b ? `مدة التوصيل التقديرية: ${a} يوم` : `مدة التوصيل التقديرية: ${a}–${b} يوم`;
  return `مدة التوصيل التقديرية: ${a ?? b} يوم`;
}

/** تطبيع رد /shipping/quote؛ available=false مع سبب عربي واضح. */
export function normalizeQuote(data) {
  const q = data?.quote && typeof data.quote === "object" ? data.quote : (data || {});
  const price = numOrNull(q.price ?? q.shipping ?? q.amount);
  const blocked = q.blocked === true || q.code === "shipping_blocked" || q.reason === "blocked";
  const available = !blocked && q.available !== false && price !== null;
  let message = str(q.message);
  if (!message && blocked) message = "عذراً، الشحن غير متاح حالياً إلى هذه المنطقة.";
  if (!message && !available) message = "عذراً، لا توجد منطقة شحن مضبوطة لعنوانك بعد؛ اختر دولة ومحافظة ومدينة أخرى أو تواصل مع الدار.";
  return {
    available, blocked, price: available ? price : null,
    currency: str(q.currency), zone: q.zone ? normalizeShippingZone(q.zone) : null,
    etaDaysMin: numOrNull(q.etaDaysMin ?? q.zone?.etaDaysMin),
    etaDaysMax: numOrNull(q.etaDaysMax ?? q.zone?.etaDaysMax),
    free: available && price === 0, message
  };
}

/** رسالة خطأ عربية لرد quote فاشل (403/404/422…) بلا ادعاء سعر. */
export function quoteErrorMessage(err) {
  const code = err?.code || err?.data?.code || "";
  if (code === "shipping_blocked" || err?.status === 403)
    return "عذراً، الشحن ممنوع حالياً إلى هذه المنطقة؛ جرّب عنواناً آخر أو تواصل مع الدار.";
  if (["no_shipping_zone", "shipping_unconfigured", "zone_not_found"].includes(code) || err?.status === 422)
    return "عذراً، لا توجد منطقة شحن مضبوطة لعنوانك بعد؛ اختر دولة ومحافظة ومدينة أخرى أو تواصل مع الدار.";
  return err?.message || "تعذر حساب الشحن الآن؛ تحقق من اختيار الدولة والمحافظة والمدينة ثم أعد المحاولة.";
}

/** إجمالي مع شحن خادمي معلوم فقط؛ المجهول يبقى null لا صفراً مختلقاً. */
export function totalsWithShipping(subtotal, discount, quote) {
  const base = Math.max(0, (Number(subtotal) || 0) - (Number(discount) || 0));
  if (!quote?.available) return { shipping: null, total: null, base };
  return { shipping: quote.price, total: Number((base + quote.price).toFixed(2)), base };
}
