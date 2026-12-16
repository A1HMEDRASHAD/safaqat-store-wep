import test from "node:test";
import assert from "node:assert/strict";
import { normalizeShippingConfig, normalizeQuote, quoteErrorMessage, regionsFor, citiesFor, etaText, totalsWithShipping } from "../js/core/shipping.js";
import { readFileSync } from "node:fs";

const cfg = normalizeShippingConfig({ zones: [
  { id: "1", country: "مصر", region: "القاهرة", city: "مدينة نصر", price: 60, enabled: true, etaDaysMin: 2, etaDaysMax: 4 },
  { id: "2", country: "مصر", region: "الجيزة", city: "الدقي", price: null, enabled: false }
]});
test("config cascade country/region/city", () => {
  assert.deepEqual(cfg.countries, ["مصر"]);
  assert.deepEqual(regionsFor(cfg, "مصر"), ["القاهرة", "الجيزة"]);
  assert.deepEqual(citiesFor(cfg, "مصر", "القاهرة"), ["مدينة نصر"]);
});
test("quote available with eta, blocked and unconfigured messages", () => {
  const q = normalizeQuote({ price: 60, etaDaysMin: 2, etaDaysMax: 4 });
  assert.equal(q.available, true); assert.match(etaText(q.etaDaysMin, q.etaDaysMax), /2–4/);
  assert.equal(normalizeQuote({ blocked: true }).available, false);
  assert.match(normalizeQuote({}).message, /لا توجد منطقة شحن/);
  assert.match(quoteErrorMessage({ status: 403 }), /ممنوع/);
  assert.match(quoteErrorMessage({ status: 422 }), /لا توجد منطقة/);
});
test("totals never invent shipping", () => {
  assert.deepEqual(totalsWithShipping(200, 20, null), { shipping: null, total: null, base: 180 });
  assert.equal(totalsWithShipping(200, 20, { available: true, price: 60 }).total, 240);
});
test("checkout, cart, invoice and policies wired", () => {
  const hub = readFileSync(new URL("../js/modules/account-hub.js", import.meta.url), "utf8");
  for (const needle of ["chk-country", "chk-region", "chk-city", "quoteShipping", "shipping: shipSel", "shippingZone"])
    assert.ok(hub.includes(needle), needle);
  const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const href of ["./shipping.html", "./returns.html", "./terms.html", "./privacy.html"])
    assert.ok(index.includes(href), href);
  for (const f of ["shipping.html", "returns.html", "terms.html"]) {
    const html = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.ok(html.includes("info@safaqatkitabiya.com"), f);
  }
});
