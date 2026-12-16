import test from "node:test";
import assert from "node:assert/strict";
import { normalizeInvoiceEmailResult, invoiceEmailOutcomeText } from "../js/core/invoice-email.js";
import { isFeatureOn } from "../js/core/features.js";

test("invoice email feature defaults on", () => {
  assert.equal(isFeatureOn({}, "orders.invoice_email"), true);
  assert.equal(isFeatureOn({}, "store.invoice_email"), true);
});

test("sent is only claimed when bridge says sent", () => {
  const r = normalizeInvoiceEmailResult({ ok: true, status: "sent" }, true, 200);
  assert.equal(r.sent, true);
  assert.match(invoiceEmailOutcomeText(r, "طلبك"), /أُرسلت فاتورتك الرسمية إلى بريدك المسجل/);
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

test("success text: house may WhatsApp, updates by email, no customer WA confirmation", () => {
  const text = invoiceEmailOutcomeText({ sent: true }, "طلبك");
  assert.match(text, /قد تتواصل معك الدار عبر واتساب/);
  assert.match(text, /ستصلك تحديثات طلبك عبر البريد الإلكتروني/);
  assert.match(text, /لا حاجة لأي تأكيد إضافي منك عبر واتساب/);
});
