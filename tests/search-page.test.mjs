import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const js = fs.readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const css = fs.readFileSync(new URL("../css/store-redesign.css", import.meta.url), "utf8");

// صفحة بحث مستقلة بدون نافذة منبثقة
assert.ok(html.includes('id="btn-open-smart-search"'), "top search icon preserved");
assert.ok(html.includes('id="search-page"'), "dedicated search page section");
assert.ok(!html.includes('id="search-overlay"'), "no popup search overlay");
assert.ok(html.includes('https://safaqatkitabiya.com/?p=search&q={search_term_string}'), "SearchAction points to search page");

// أدوات البحث الكاملة والتصفية بهوية المتجر (.pill-btn لا .filter-chip غير المعرفة)
for (const type of ["all", "book", "author", "bundle", "package", "contract", "distributor", "tag"]) {
  assert.ok(html.includes(`data-search-filter="${type}"`), `missing filter chip: ${type}`);
}
assert.ok(!/class="filter-chip search-filter-chip/.test(html), "use .pill-btn in Store");
for (const id of [
  "search-sort",
  "search-book-format",
  "btn-search-free",
  "btn-search-verified",
  "btn-search-share",
  "btn-search-reset",
  "btn-clear-smart-search",
  "search-result-count",
  "btn-search-load-more"
]) {
  assert.ok(html.includes(`id="${id}"`), `missing control #${id}`);
}
assert.ok(html.includes('aria-label="ابحث في الكتب والمؤلفين والوسوم والعروض والباقات ونقاط التوزيع"'));

// منطق آمن: لا سباق closeSmartSearch() قبل navigate()، وحفظ آمن للسجل، وترتيب كامل قبل التصفية، ومزامنة الرابط
assert.ok(js.includes('page === "search"') && js.includes('navigate("search")'));
assert.ok(js.includes("btn-clear-recent-searches") && js.includes("data-remove-recent"));
assert.ok(!/closeSmartSearch\(\);\s*navigate\(/.test(js), "no history.back race before navigate");
assert.ok(js.includes("Math.max(pool.length, 500)"), "rank full pool before filtering");
assert.ok(js.includes("syncSearchUrl()"), "sync q/type/sort/filters to URL");
assert.ok(js.includes("readRecentSearches"), "safe JSON.parse wrapper");

// CSS: صفحة بحث كاملة ملء الشاشة دون إطار بطاقة ولا ضبابية، وتباين WCAG AA، وشريط علوي ثابت top: 0
assert.match(css, /body\.is-search-page\s+\.site-banner[\s\S]*?display:\s*none\s*!important/);
assert.match(css, /\.search-page\s*\{[^}]*min-height:\s*100dvh/s);
assert.match(css, /\.search-page-card\s*\{[^}]*backdrop-filter:\s*none\s*!important[^}]*border-radius:\s*0\s*!important[^}]*border:\s*none\s*!important[^}]*box-shadow:\s*none\s*!important/s);
assert.match(css, /:root\[data-sfq-theme="dark"\]\s+\.search-filter-chip\.is-active\s*\{[^}]*#C8374F/s);
assert.match(css, /\.search-page\s+\.search-overlay-bar\s*\{[^}]*top:\s*0;/s);
assert.match(css, /button\[aria-busy="true"\]/);
assert.ok(!html.includes('class="search-page-head"'), "no header block above full-screen search");
assert.ok(!css.includes("#9E1B32"), "no stale garnet fallback in search styles");


// بحث الجوال: احتواء كامل داخل الشاشة، لا قص ولا اتساع خارج الجهاز
assert.ok(css.includes("بحث الجوال أحمد 2026-12-20"), "mobile search containment layer");
assert.match(css, /\.search-page\{[^}]*overflow-x:clip/);
assert.match(css, /\.search-quick-grid\{[^}]*repeat\(2,minmax\(0,1fr\)\)/);
assert.match(css, /\.search-overlay-results[^{]*\{display:block;width:100%;max-width:100%;min-width:0/);

console.log("store search page OK");
