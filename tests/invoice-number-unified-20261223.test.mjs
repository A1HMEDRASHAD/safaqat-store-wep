import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { invoiceNumberOf } from "../js/core/invoice-number.js";
import { buildOrderWhatsAppText, buildSubscriptionWhatsAppText } from "../js/core/checkout-messages.js";

// رقم أحمد الحقيقي من فاتورة البريد: نفسه في واتساب والحساب والفاتورة
const AHMED_INV = "INV-20261223-B2572D5D1C";
const order = {
  id: "ord_x1", orderNumber: "SFQ-20261223-AAAAAAAAAA", invoiceNumber: AHMED_INV,
  customer: { name: "أحمد", phone: "01001234567" }, items: [{ title: "يمنستان", qty: 1, unitPrice: 100 }],
  total: 100, createdAt: "2026-12-23T10:00:00.000Z"
};
assert.equal(invoiceNumberOf(order, order.id), AHMED_INV);
const wa = buildOrderWhatsAppText(order, { siteName: "دار صفقات كتابية" });
assert.ok(wa.includes(`رقم الفاتورة: ${AHMED_INV}`), wa);
assert.ok(!wa.includes(order.orderNumber), wa);

const sub = {
  id: "sub_x1", ticketCode: "SFQ-SUB-20261223-BBBBBBBBBB", invoiceNumber: "INV-20261223-CCCCCCCCCC",
  customerName: "أحمد", customerPhone: "01001234567", targetEmail: "a@example.com",
  packageName: "شهر", durationDays: 30, maxDevices: 5, total: 47.99, createdAt: "2026-12-23T10:00:00.000Z"
};
const waSub = buildSubscriptionWhatsAppText(sub, { siteName: "دار صفقات كتابية" });
assert.ok(waSub.includes("رقم فاتورة الاشتراك: INV-20261223-CCCCCCCCCC"), waSub);
assert.ok(!waSub.includes(sub.ticketCode), waSub);

// قديم بلا رقم مخزّن: اشتقاق حتمي مطابق للجسر والكنترول
const legacy = { id: "ord_old", orderNumber: "SFQ-1", createdAt: { seconds: Date.parse("2026-12-20T08:00:00.000Z") / 1000 } };
assert.match(invoiceNumberOf(legacy, "ord_old"), /^INV-20261220-[0-9A-F]{8}$/);

const hub = readFileSync(new URL("../js/modules/account-hub.js", import.meta.url), "utf8");
assert.ok(hub.includes("invoiceNumber: created.invoiceNumber"));
assert.ok(!hub.includes("String(order.orderNumber || order.id.slice"));
const subs = readFileSync(new URL("../js/modules/subscriptions-view.js", import.meta.url), "utf8");
assert.ok(subs.includes("invoiceNumber: created.invoiceNumber"));
assert.ok(!subs.includes("String(ord.ticketCode || ord.id.slice"));
console.log("store invoice-number-unified ok");
