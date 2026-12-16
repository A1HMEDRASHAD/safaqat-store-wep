/* عملة المتجر في الواجهة — مصدر الحقيقة إعداد الجسر الخادمي
 * (GET /currency و/features.currency). هنا عرض فقط: لا تحويل أسعار
 * في المتصفح أبداً، والطلبات القديمة تُعرض بعملتها المحفوظة. */

export const CURRENCY_SYMBOLS = {
  EGP: "ج.م", SAR: "ر.س", YER: "ر.ي", AED: "د.إ", KWD: "د.ك",
  QAR: "ر.ق", OMR: "ر.ع", BHD: "د.ب", USD: "$", EUR: "€", GBP: "£"
};

export function currencyCodeClean(v) {
  return String(v || "").trim().toUpperCase();
}

export function symbolForCurrency(code, fallback = "ج.م") {
  return CURRENCY_SYMBOLS[currencyCodeClean(code)] || fallback;
}

/** فرض إعداد عملة الجسر فوق إعدادات العرض؛ يعيد true إن تغير شيء. */
export function applyCurrencyConfig(settings, cfg) {
  if (!settings || !cfg?.baseCurrency) return false;
  const changed = settings.currencyCode !== cfg.baseCurrency ||
    settings.currency !== cfg.baseSymbol;
  settings.currencyCode = cfg.baseCurrency;
  settings.currency = cfg.baseSymbol || symbolForCurrency(cfg.baseCurrency);
  settings.currencyLabel = cfg.baseLabel || cfg.baseCurrency;
  return changed;
}

/** رمز عملة طلب محفوظ (قديم أو جديد)؛ بلا عملة محفوظة = رمز المتجر الحالي. */
export function orderCurrencySymbol(order, fallbackSymbol = "ج.م") {
  const code = currencyCodeClean(order?.currency || order?.currencyCode || "");
  if (code && CURRENCY_SYMBOLS[code]) return order.currencySymbol || CURRENCY_SYMBOLS[code];
  return fallbackSymbol;
}

/** كوبون موسوم بعملة أخرى لا يسري على طلبات عملة المتجر الحالية. */
export function couponCurrencyError(coupon, currentCode) {
  const code = currencyCodeClean(coupon?.currency || "");
  const current = currencyCodeClean(currentCode || "");
  if (!code || !current || code === current) return "";
  return `هذا الكوبون بعملة ${code} ولا يسري على طلبات ${current} حالياً.`;
}
