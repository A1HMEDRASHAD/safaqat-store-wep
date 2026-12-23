import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../js/modules/home-view.js", import.meta.url), "utf8");
const detail = readFileSync(new URL("../js/modules/book-detail.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../css/store-redesign.css", import.meta.url), "utf8");

test("preview-only badge never appears on a buyable/discounted book", () => {
  assert.match(home, /const previewOnly = readingFileMissing && !canBuyPaper && !noPrice;/);
  assert.match(home, /previewOnly \? `[\s\S]*?للاستعراض فقط/);
  assert.doesNotMatch(home, /readingFileMissing \? `[\s\S]*?للاستعراض/);
  assert.match(detail, /readingFileMissing && !canBuyPaper/);
});

test("cover badges are one slim nowrap line everywhere", () => {
  assert.match(css, /\.book-card-badges \{[^}]*max-width: calc\(100% - 12px\)/);
  assert.match(css, /\.book-card-badges \.badge,\s*\.book-card-badges \.discount-ribbon-anim \{[^}]*white-space: nowrap;[^}]*font-size: 0\.62rem;/);
  assert.doesNotMatch(css, /\.book-card-badges \.badge,\s*\.discount-ribbon-anim \{[^}]*white-space: normal;/);
});
