// اختبارات نقية: حساب كوبون السلة (مرآة الجسر) وعقد PayPal مع الجسر.
import test from "node:test";
import assert from "node:assert/strict";
import { calculateCouponTotals, couponWindowError } from "../js/core/coupon-logic.js";
import {
  buildOnlinePaymentRequest, parsePaypalReturn,
  serializePendingPayment, parsePendingPayment, isAllowedApprovalUrl
} from "../js/core/online-payment.js";
import { buildInvoiceEmailRequest } from "../js/core/invoice-email.js";
import { buildOrderWhatsAppText } from "../js/core/checkout-messages.js";

const items = [
  { id: "b1", unitPrice: 100, qty: 1, categoryId: "cat1", branchId: "br1" },
  { id: "b2", unitPrice: 100, qty: 1, categoryId: "cat2", branchId: "br2" }
];

test("كوبون: سقف خصم وفئة وفرع وشحن صريح", () => {
  const capped = calculateCouponTotals(
    { type: "percent", value: 50, maxDiscount: 30, scope: "all" }, items, 0);
  assert.equal(capped.subtotal, 200);
  assert.equal(capped.discount, 30);
  assert.equal(capped.shipping, 0);
  assert.equal(capped.total, 170);

  const byCategory = calculateCouponTotals(
    { type: "percent", value: 10, scope: "categories", categoryIds: ["cat1"] }, items, 25);
  assert.equal(byCategory.discount, 10);
  assert.equal(byCategory.shipping, 25);
  assert.equal(byCategory.total, 215);

  const byBranchMiss = calculateCouponTotals(
    { type: "fixed", value: 10, scope: "branches", branchIds: ["br9"] }, items, 0);
  assert.equal(byBranchMiss.discount, 0);
  assert.equal(byBranchMiss.noMatchingBook, true);

  const minNotMet = calculateCouponTotals(
    { type: "percent", value: 10, scope: "all", minOrder: 500 }, items, 0);
  assert.equal(minNotMet.minNotMet, true);
  assert.equal(minNotMet.total, 200);
});

test("كوبون: بداية صلاحية وانتهاء وإيقاف برسائل عربية", () => {
  const now = Date.parse("2026-12-16T00:00:00Z");
  assert.match(couponWindowError({ active: true, startsAt: "2026-12-20T00:00:00Z" }, now), /لم يبدأ بعد/);
  assert.match(couponWindowError({ active: true, expiresAt: "2026-12-01T00:00:00Z" }, now), /انتهت صلاحية/);
  assert.match(couponWindowError({ active: false }, now), /موقوف/);
  assert.equal(couponWindowError({ active: true, startsAt: "2026-12-01T00:00:00Z" }, now), "");
});

test("PayPal: حمولة معرّفات فقط وعودة ومحاولة معلّقة", () => {
  assert.deepEqual(buildOnlinePaymentRequest("order", "ord1"),
    { kind: "order", orderId: "ord1" });
  assert.deepEqual(buildOnlinePaymentRequest("subscription_order", "sub1", "PP-1"),
    { kind: "subscription", orderId: "sub1", paypalOrderId: "PP-1" });
  assert.equal(buildOnlinePaymentRequest("order", ""), null);
  assert.deepEqual(parsePaypalReturn("?token=PP-9&PayerID=ABC"),
    { paypalOrderId: "PP-9", payerId: "ABC" });
  assert.equal(parsePaypalReturn("?token=PP-9"), null);
  const raw = serializePendingPayment("subscription", "sub1", "PP-1");
  assert.deepEqual(parsePendingPayment(raw),
    { kind: "subscription", orderId: "sub1", paypalOrderId: "PP-1" });
  assert.equal(parsePendingPayment("ليس json"), null);
  assert.equal(isAllowedApprovalUrl("https://www.sandbox.paypal.com/checkoutnow?token=x"), true);
  assert.equal(isAllowedApprovalUrl("https://paypal.com.evil.example/"), false);
});

test("فاتورة ورسالة تأكيد: عقد الجسر وشحن صريح", () => {
  assert.deepEqual(buildInvoiceEmailRequest("subscription_order", "sub1"),
    { kind: "subscription", orderId: "sub1" });
  const text = buildOrderWhatsAppText(
    { orderNumber: "SFQ-1", customer: { name: "عميل", phone: "0100", address: "القاهرة" },
      items: [{ title: "كتاب", qty: 1, unitPrice: 100 }],
      subtotal: 100, discount: 10, couponCode: "CAP", shipping: 0, total: 90 },
    { siteName: "صفقات", money: (n) => `${n} جنيه` });
  assert.match(text, /الشحن: 0 جنيه/);
  assert.match(text, /الإجمالي المستحق عند الاستلام: 90 جنيه/);
});
