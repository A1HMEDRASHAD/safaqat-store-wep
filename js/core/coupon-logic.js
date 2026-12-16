/* منطق كوبون نقي للعرض في السلة/الاشتراك — مرآة حساب الجسر الخادمي.
 * العرض هنا تقريبي للعميل فقط؛ الحسم النهائي للخصم والإجمالي في الجسر
 * عند إنشاء الطلب (لا يُوثق بأي مبلغ من المتصفح). كوبون واحد لكل طلب. */

import { couponCurrencyError } from "./currency.js";

const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

function idSet(raw) {
  return new Set((Array.isArray(raw) ? raw : []).map((x) => String(x || "").trim()).filter(Boolean));
}

/** حالة صلاحية الكوبون زمنياً/تفعيلياً كما يراها العميل (رسالة عربية). */
export function couponWindowError(coupon, now = Date.now(), currentCurrencyCode = "") {
  if (!coupon) return "";
  const currencyError = couponCurrencyError(coupon, currentCurrencyCode);
  if (currencyError) return currencyError;
  if (coupon.active === false) return "الكوبون موقوف حالياً.";
  const starts = coupon.startsAt ? Date.parse(String(coupon.startsAt)) : NaN;
  if (Number.isFinite(starts) && starts > now) {
    return `هذا الكوبون لم يبدأ بعد؛ يبدأ في ${new Date(starts).toISOString().slice(0, 10)}.`;
  }
  const exp = coupon.expiresAt ? Date.parse(String(coupon.expiresAt)) : NaN;
  if (Number.isFinite(exp) && exp <= now) return "انتهت صلاحية الكوبون.";
  if (Number(coupon.maxUses || 0) > 0 && Number(coupon.usedCount || 0) >= Number(coupon.maxUses)) {
    return "استُنفدت مرات استخدام الكوبون.";
  }
  return "";
}

/** المبلغ المؤهل: كتب محددة و/أو فئات و/أو فروع (تقاطع عند الاجتماع). */
export function couponEligibleAmount(coupon, items, subtotal) {
  const scope = String(coupon?.scope || "all");
  const bookIds = scope === "specific_books" ? idSet(coupon.targetBookIds) : new Set();
  const categoryIds = idSet(coupon?.categoryIds);
  const branchIds = idSet(coupon?.branchIds);
  if (!bookIds.size && !categoryIds.size && !branchIds.size) {
    return { eligible: money(subtotal), filtered: false };
  }
  const eligible = (items || []).filter((i) =>
    (!bookIds.size || bookIds.has(String(i.id))) &&
    (!categoryIds.size || categoryIds.has(String(i.categoryId || ""))) &&
    (!branchIds.size || branchIds.has(String(i.branchId || "")))
  ).reduce((s, i) => s + (Number(i.unitPrice) || 0) * (Number(i.qty) || 1), 0);
  return { eligible: money(eligible), filtered: true };
}

/** الخصم: نسبة/مبلغ مع سقف maxDiscount اختياري. */
export function couponDiscountAmount(coupon, eligible) {
  const value = Math.max(0, Number(coupon?.value) || 0);
  let discount = coupon?.type === "percent"
    ? (eligible * Math.min(100, value)) / 100
    : Math.min(eligible, value);
  const cap = Number(coupon?.maxDiscount || 0);
  if (Number.isFinite(cap) && cap > 0) discount = Math.min(discount, cap);
  return money(Math.max(0, Math.min(eligible, discount)));
}

/**
 * حساب عرض السلة: {subtotal, discount, total, shipping, eligible,
 * minNotMet, noMatchingBook}. الشحن قيمة خادمية معروفة من إعداد الجسر
 * (0 افتراضياً) تُمرَّر من المستدعي؛ لا تُخترع هنا.
 */
export function calculateCouponTotals(coupon, items, shipping = 0, currentCurrencyCode = "") {
  const clean = Array.isArray(items) ? items : [];
  const subtotal = money(clean.reduce(
    (s, i) => s + (Number(i.unitPrice) || 0) * (Number(i.qty) || 1), 0));
  const ship = money(Math.max(0, Number(shipping) || 0));
  if (!coupon) {
    return { subtotal, discount: 0, shipping: ship, total: money(subtotal + ship), eligible: subtotal };
  }
  if (couponCurrencyError(coupon, currentCurrencyCode)) {
    return { subtotal, discount: 0, shipping: ship, total: money(subtotal + ship),
      eligible: 0, currencyMismatch: true };
  }
  if (Number(coupon.minOrder || 0) > 0 && subtotal < Number(coupon.minOrder)) {
    return { subtotal, discount: 0, shipping: ship, total: money(subtotal + ship), eligible: 0, minNotMet: true };
  }
  const { eligible, filtered } = couponEligibleAmount(coupon, clean, subtotal);
  if (filtered && eligible <= 0) {
    return { subtotal, discount: 0, shipping: ship, total: money(subtotal + ship), eligible: 0, noMatchingBook: true };
  }
  const discount = couponDiscountAmount(coupon, eligible);
  return {
    subtotal, discount, shipping: ship, eligible,
    total: money(Math.max(0, subtotal - discount) + ship)
  };
}
