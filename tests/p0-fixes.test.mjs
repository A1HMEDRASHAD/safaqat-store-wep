// اختبارات انحدار حزمة P0 للمتجر العام (ReferenceErrors / خصوصية الإيصالات / XSS الشحن)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("assistant-view لا يستدعي الدالة غير المعرفة applyLifeToStage", () => {
  const src = read("../js/modules/assistant-view.js");
  assert.doesNotMatch(src, /applyLifeToStage\s*\(/);
});

test("subscriptions-view لا يحتوي متغير pkg/vip خارج النطاق داخل قائمة الطلبات", () => {
  const src = read("../js/modules/subscriptions-view.js");
  const ordersStart = src.indexOf("${mySubOrders.map(");
  assert.ok(ordersStart > -1, "قسم طلبات الاشتراكات موجود");
  const ordersEnd = src.indexOf("`).join(\"\")", ordersStart);
  const ordersBlock = src.slice(ordersStart, ordersEnd);
  assert.doesNotMatch(ordersBlock, /data-trial-pkg/);
  assert.doesNotMatch(ordersBlock, /\bpkg\./);
  // زر التجربة المجانية الصحيح داخل بطاقات الباقات محفوظ
  assert.match(src.slice(0, ordersStart), /data-trial-pkg/);
});

test("رفع إيصالات التحويل البنكي يتم في المسار الخاص private/receipts بلا بديل عام", () => {
  const src = read("../js/core/bridge-client.js");
  const fnStart = src.indexOf("export async function uploadTransferReceipt");
  assert.ok(fnStart > -1);
  const fnBlock = src.slice(fnStart, src.indexOf("\n}\n", fnStart) + 3);
  assert.match(fnBlock, /postFile\(file,\s*"private\/receipts"\)/);
  assert.doesNotMatch(fnBlock, /public\/receipts/);
  assert.doesNotMatch(fnBlock, /public\/avatars/);
});

test("shipping.html لا يستخدم innerHTML عند عرض مناطق الشحن الواردة من الخادم", () => {
  const src = read("../shipping.html");
  assert.doesNotMatch(src, /\.innerHTML\s*=/);
  assert.match(src, /createElement\("strong"\)/);
  assert.match(src, /textContent/);
});
