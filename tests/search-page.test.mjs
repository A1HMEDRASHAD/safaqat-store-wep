import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const js = fs.readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const css = fs.readFileSync(new URL("../css/store-search.css", import.meta.url), "utf8");
const synonyms = fs.readFileSync(new URL("../js/core/search-synonyms.js", import.meta.url), "utf8");

// بحث واحد موحد للزبون فقط: زر واحد في البانر، صفحة واحدة، لا نافذة منبثقة
assert.ok(html.includes('id="btn-open-smart-search"'), "top search icon preserved");
assert.ok(html.includes('id="search-page"'), "dedicated search page section");
assert.ok(!html.includes('id="search-overlay"'), "no popup search overlay");
assert.ok(html.includes('https://safaqatkitabiya.com/?p=search&q={search_term_string}'), "SearchAction points to search page");
assert.equal((html.match(/id="smart-global-search"/g) || []).length, 1, "one search input only");
assert.ok(!html.includes('id="search-sort"') && !html.includes('id="search-book-format"'), "no native selects in search");

// هيكل الكنترول: رأس هادئ + درج فلاتر بعدّاد + نتائج متمررة + شريط واحد أسفل
for (const id of ["btn-store-search-filters-toggle", "store-search-filters-count",
  "btn-search-free", "btn-search-verified", "btn-search-share", "btn-search-reset",
  "btn-clear-smart-search", "search-result-count", "btn-search-load-more", "btn-store-search-voice"]) {
  assert.ok(html.includes(`id="${id}"`), `missing control #${id}`);
}
for (const type of ["all", "book", "author", "bundle", "package", "contract", "distributor", "tag"]) {
  assert.ok(html.includes(`data-search-filter="${type}"`), `missing filter chip: ${type}`);
}
assert.ok(html.includes("search-bar-row search-bottom-bar"), "bottom search bar in flow");
assert.ok(html.includes("interactive-widget=resizes-content"), "keyboard resizes content");
assert.ok(html.includes("./css/store-search.css"), "store search css linked");
assert.match(css, /\.search-page\s*\{[^}]*height:var\(--vvh,100dvh\)/s, "page height = visible viewport");
assert.match(css, /\.search-page \.search-page-results\{[^}]*overflow-y:auto/s, "results scroll alone");
assert.match(css, /\.search-bottom-bar \.search-field-shell:focus-within\{border-color:rgba\(31,23,22,\.22\)/, "no red focus border");
assert.ok(css.includes("body.is-search-page .site-banner"), "banner hidden on search page");

// منطق آمن: مزامنة رابط، سجل آمن، ترتيب كامل قبل التصفية، viewport وبحث صوتي
assert.ok(js.includes('page === "search"') && js.includes('navigate("search")'));
assert.ok(js.includes("btn-clear-recent-searches") && js.includes("data-remove-recent"));
assert.ok(!/closeSmartSearch\(\);\s*navigate\(/.test(js), "no history.back race before navigate");
assert.ok(js.includes("Math.max(pool.length, 500)"), "rank full pool before filtering");
assert.ok(js.includes("syncSearchUrl()"), "sync q/type/sort/filters to URL");
assert.ok(js.includes("readRecentSearches"), "safe JSON.parse wrapper");
assert.ok(js.includes("visualViewport") && js.includes("--vvh"), "visual viewport sync");
assert.ok(js.includes("deepSearchText(b)"), "books searched deep incl. description");

// للزبون فقط: لا مفاهيم كنترول في المرادفات ولا إعدادات في صفحة البحث
for (const banned of ["رواتب", "صلاحيات", "إعدادات", "موظف", "مخزون", "محاسبة"]) {
  assert.ok(!synonyms.includes(`"${banned}"`), `no kontrol concept in store synonyms: ${banned}`);
}
assert.ok(!/data-search-filter="(settings|section|employee|order|customer)"/.test(html), "no kontrol filters");

// لا خانة بحث ثانية في الأقسام (منتقي منطقة الشحن أداة نموذج لا بحث)
const authors = fs.readFileSync(new URL("../js/modules/authors-view.js", import.meta.url), "utf8");
assert.ok(!authors.includes('type="search"'), "authors page has no second search box");
assert.ok(authors.includes('navigate("search?type=author")'), "authors button opens unified search");

console.log("store search page OK");
