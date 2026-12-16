// عملة المتجر: إعداد الجسر يغلب، قديم بعملته، كوبون بعملة أخرى محجوب.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCurrencyConfig, orderCurrencySymbol, couponCurrencyError } from "../js/core/currency.js";
import { calculateCouponTotals, couponWindowError } from "../js/core/coupon-logic.js";

test("إعداد عملة الجسر يفرض الرمز والكود فوق إعدادات العرض", () => {
  const settings = { currency: "ر.س", currencyCode: "SAR" };
  assert.equal(applyCurrencyConfig(settings, { baseCurrency: "EGP", baseSymbol: "ج.م", baseLabel: "جنيه مصري" }), true);
  assert.equal(settings.currency, "ج.م");
  assert.equal(settings.currencyCode, "EGP");
  assert.equal(applyCurrencyConfig(settings, { baseCurrency: "EGP", baseSymbol: "ج.م" }), false);
});

test("طلب قديم يُعرض بعملته المحفوظة لا بعملة المتجر الحالية", () => {
  assert.equal(orderCurrencySymbol({ currency: "EGP" }, "ر.س"), "ج.م");
  assert.equal(orderCurrencySymbol({ currency: "SAR" }, "ج.م"), "ر.س");
  assert.equal(orderCurrencySymbol({}, "ر.س"), "ر.س");
});

test("كوبون بعملة أخرى محجوب في العرض كما في الجسر", () => {
  const coupon = { type: "fixed", value: 10, currency: "EGP", active: true };
  assert.match(couponCurrencyError(coupon, "SAR"), /EGP/);
  assert.match(couponWindowError(coupon, Date.now(), "SAR"), /لا يسري/);
  const totals = calculateCouponTotals(coupon, [{ id: "b1", unitPrice: 100, qty: 1 }], 0, "SAR");
  assert.equal(totals.discount, 0);
  assert.equal(totals.currencyMismatch, true);
  const ok = calculateCouponTotals(coupon, [{ id: "b1", unitPrice: 100, qty: 1 }], 0, "EGP");
  assert.equal(ok.discount, 10);
});

test("المتجر يقرأ العملة من الجسر وSEO الكتاب بعملة المتجر", () => {
  const store = readFileSync(new URL("../js/core/store.js", import.meta.url), "utf8");
  assert.match(store, /data\.currency/);
  assert.match(store, /applyCurrencyConfig\(Store\.settings, Store\.currencyConfig\)/);
  const detail = readFileSync(new URL("../js/modules/book-detail.js", import.meta.url), "utf8");
  assert.match(detail, /priceCurrency: Store\.settings\.currencyCode/);
  assert.doesNotMatch(detail, /priceCurrency: "SAR"/);
});
