import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const ui = readFileSync(new URL("../js/core/ui.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../css/components.css", import.meta.url), "utf8");
const hub = readFileSync(new URL("../js/modules/account-hub.js", import.meta.url), "utf8");

test("store invoice: transparent glass banner, red frame, logo visible", () => {
  assert.match(ui, /sfq-invoice-banner/);
  assert.match(ui, /backdrop-filter:blur\(18px\) saturate\(165%\)/);
  assert.match(ui, /border:1\.5px solid rgba\(200,16,46,0\.55\)/);
  assert.ok(!ui.includes("linear-gradient(135deg,${safeBrand}"), "solid red banner removed");
  assert.match(ui, /height:46px;width:auto;max-width:152px/);
  assert.match(ui, /safaqat-stamp\.jpg/);
  assert.match(ui, /invoiceStampBlock\(invoiceCode/);
  assert.match(ui, /invoiceWatermark\(\)/);
  assert.match(ui, /رمز التحقق/);
  assert.match(hub, /shippingText:/);
  assert.match(css, /@media \(max-width:767px\)[\s\S]*?sfq-invoice-parties/);
  assert.match(css, /@media print[\s\S]*?sfq-invoice-banner\{backdrop-filter:none/);
});
