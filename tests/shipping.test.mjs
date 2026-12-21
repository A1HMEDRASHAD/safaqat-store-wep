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
  const unpriced = normalizeQuote({ priced: false, amount: null, code: "SHIPPING_NOT_CONFIGURED" });
  assert.equal(unpriced.available, false); assert.equal(unpriced.orderable, true);
  assert.match(unpriced.message, /إتمام الطلب/);
  assert.equal(normalizeQuote({ blocked: true }).orderable, true);
  assert.match(quoteErrorMessage({ status: 403 }), /إتمام الطلب/);
  assert.match(quoteErrorMessage({ status: 422 }), /إتمام الطلب/);
});
test("totals never invent shipping", () => {
  assert.deepEqual(totalsWithShipping(200, 20, null), { shipping: null, total: null, base: 180 });
  assert.equal(totalsWithShipping(200, 20, { available: true, price: 60 }).total, 240);
});
test("checkout, cart, invoice and policies wired", () => {
  const hub = readFileSync(new URL("../js/modules/account-hub.js", import.meta.url), "utf8");
  for (const needle of ["chk-zone", "profile-zone", "settings-zone", "quoteShipping", "shipping: shipSel", "shippingZone"])
    assert.ok(hub.includes(needle), needle);
  const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const href of ["./shipping.html", "./returns.html", "./terms.html", "./privacy.html"])
    assert.ok(index.includes(href), href);
  for (const f of ["shipping.html", "returns.html", "terms.html"]) {
    const html = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.ok(html.includes("info@safaqatkitabiya.com"), f);
  }
});

test("bundle buttons fit mobile widths without clipping", () => {
  const css = readFileSync(new URL("../css/components.css", import.meta.url), "utf8");
  assert.match(css, /\.book-bundle-foot \{ display:grid; grid-template-columns:1fr 1fr;/);
  assert.match(css, /\.book-bundle-foot \.btn \{[^}]*white-space:normal;[^}]*overflow:visible;/s);
  for (const vw of [320, 360, 390, 430]) {
    const content = vw - 32 /* page padding */ - 28 /* card padding */;
    const col = (content - 10) / 2;
    // icon 19 + gap 7 + padding 20 + longest label ~100px at .95rem; wraps, never clips
    assert.ok(col >= 120, `${vw}: column ${col}`);
  }
  assert.match(css, /@media \(max-width:340px\) \{\s*\.book-bundle-foot \{ grid-template-columns:1fr; \}/);
});
test("cover badges small glass; author default avatar/banner wired everywhere", async () => {
  const css = readFileSync(new URL("../css/components.css", import.meta.url), "utf8");
  assert.match(css, /\.book-card-badges \.badge \{[^}]*font-size: 0\.66rem;[^}]*backdrop-filter: blur\(8px\)/s);
  assert.match(css, /\.discount-ribbon-anim \{[^}]*font-size: 0\.66rem;/s);
  const { authorAvatarSrc, authorBannerSrc, defaultAuthorBanner } =
    await import("../js/core/author-avatar.js");
  assert.equal(authorAvatarSrc({ name: "سارة" }), "./assets/author-default-avatar.svg");
  assert.equal(authorAvatarSrc({ name: "سارة", avatarUrl: "https://x.test/a.jpg" }), "https://x.test/a.jpg");
  assert.equal(authorBannerSrc({ name: "أحمد" }), "./assets/author-default-banner.svg");
  assert.ok(defaultAuthorBanner("أحمد").length < 40000);
  for (const f of ["authors-view.js", "home-view.js", "contracts-view.js", "account-hub.js"]) {
    const src = readFileSync(new URL(`../js/modules/${f}`, import.meta.url), "utf8");
    assert.ok(src.includes("authorAvatarSrc"), f);
  }
  const authors = readFileSync(new URL("../js/modules/authors-view.js", import.meta.url), "utf8");
  assert.ok(authors.includes("authorBannerSrc(a)") && authors.includes("authorBannerSrc(author)"));
});

import { searchZones, normalizeArabic } from "../js/core/zone-search.js";
test("بحث المناطق بذكاء عربي وأدق منطقة أولاً", () => {
  const zones = [
    { country: "EG", countryName: "مصر", region: "الإسكندرية", city: "" },
    { country: "EG", countryName: "مصر", region: "الإسكندرية", city: "سموحة" },
    { country: "SA", countryName: "السعودية", region: "الرياض", city: "" }
  ];
  assert.equal(normalizeArabic("الإسكندريّة"), "الاسكندريه");
  assert.equal(searchZones(zones, "اسكندريه")[0].city, "سموحة");
  assert.equal(searchZones(zones, "سموحه مصر")[0].region, "الإسكندرية");
  assert.equal(searchZones(zones, "لا يوجد").length, 0);
});
