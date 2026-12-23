import test from "node:test";
import assert from "node:assert/strict";
import { normalizeInvoiceEmailResult, invoiceEmailOutcomeText } from "../js/core/invoice-email.js";
import { isFeatureOn } from "../js/core/features.js";
import { buildOrderWhatsAppText, buildSubscriptionWhatsAppText } from "../js/core/checkout-messages.js";

test("invoice email feature defaults on", () => {
  assert.equal(isFeatureOn({}, "orders.invoice_email"), true);
  assert.equal(isFeatureOn({}, "store.invoice_email"), true);
});

test("sent is only claimed when bridge says sent", () => {
  const r = normalizeInvoiceEmailResult({ ok: true, status: "sent" }, true, 200);
  assert.equal(r.sent, true);
  assert.match(invoiceEmailOutcomeText(r, "طلبك"), /أُرسلت فاتورتك الرسمية بكامل بياناتها إلى بريدك المسجل/);
});

test("queued_provider is queued, not sent", () => {
  const r = normalizeInvoiceEmailResult({ ok: true, status: "queued_provider" }, true, 202);
  assert.equal(r.queued, true);
  assert.equal(r.sent, false);
  const text = invoiceEmailOutcomeText(r, "طلبك");
  assert.match(text, /في طابور الإرسال/);
  assert.doesNotMatch(text, /^أُرسلت/);
});

test("failed/rejected never claims sending", () => {
  for (const r of [
    normalizeInvoiceEmailResult({ ok: false, status: "failed" }, false, 502),
    normalizeInvoiceEmailResult({ ok: false, status: "sent" }, false, 403),
    normalizeInvoiceEmailResult({}, false, 0)
  ]) {
    assert.equal(r.failed, true);
    assert.match(invoiceEmailOutcomeText(r, "اشتراكك"), /تعذّر تأكيد إرسال/);
  }
});

test("success text: invoice saved in account, updates on site and by email", () => {
  const text = invoiceEmailOutcomeText({ sent: true }, "طلبك", "طلباتي");
  assert.match(text, /أُرسلت فاتورتك الرسمية بكامل بياناتها إلى بريدك المسجل/);
  assert.match(text, /محفوظة في حسابك بالموقع وظاهرة لديك في «طلباتي»/);
  assert.match(text, /تنعكس أساساً على الموقع وحسابك، وتُرسل إلى بريدك في الوقت نفسه/);
});

test("failed email still keeps invoice and updates on the site", () => {
  const text = invoiceEmailOutcomeText({ failed: true }, "اشتراكك", "طلبات اشتراكك");
  assert.match(text, /محفوظة في حسابك بالموقع/);
  assert.match(text, /موجودة دائماً في الموقع حتى لو انتهت حصة البريد/);
});

test("manual WhatsApp order text carries full order and invoice data", () => {
  const text = buildOrderWhatsAppText(
    { id: "ord_t", orderNumber: "SFQ-1", invoiceNumber: "INV-20261223-B2572D5D1C", customer: { name: "عميل", phone: "9665" }, location: { address: "عنوان" },
      items: [{ title: "كتاب", qty: 2, unitPrice: 50 }], subtotal: 100, discount: 10, couponCode: "X", total: 90 },
    { siteName: "دار صفقات كتابية", email: "a@b.com", money: (n) => `${n} ر.س` }
  );
  assert.match(text, /أودّ تأكيد طلبي/);
  assert.match(text, /رقم الفاتورة: INV-20261223-B2572D5D1C/);
  assert.match(text, /كتاب × 2 — 100 ر\.س/);
  assert.match(text, /الإجمالي المستحق عند الاستلام: 90 ر\.س/);
});

test("manual WhatsApp subscription text carries ticket, package and receipt state", () => {
  const text = buildSubscriptionWhatsAppText(
    { id: "sub_t", ticketCode: "SFQ-SUB-1", invoiceNumber: "INV-20261223-CCCCCCCCCC", customerName: "عميل", customerPhone: "9665", targetEmail: "a@b.com",
      packageName: "VIP", durationDays: 30, maxDevices: 5, paymentMethodName: "بنك", receiptUrl: "x", total: 99 },
    { siteName: "دار صفقات كتابية", money: (n) => `${n} ر.س` }
  );
  assert.match(text, /رقم فاتورة الاشتراك: INV-20261223-CCCCCCCCCC/);
  assert.match(text, /إيصال التحويل: مرفوع في الموقع/);
  assert.match(text, /المبلغ النهائي: 99 ر\.س/);
});
