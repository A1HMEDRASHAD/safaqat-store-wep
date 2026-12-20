import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const css=readFileSync(new URL("../css/assistant-and-quote.css",import.meta.url),"utf8");
test("quotes horizontal full-width adaptive, author inline",()=>{
 assert.match(css,/اقتباسات أفقية أحمد 2026-12-20/);
 assert.match(css,/\.quote-ribbon-content,\.hero-quote-content\{display:flex;flex-direction:row;flex-wrap:wrap/);
 assert.match(css,/\.quote-ribbon-line,\.hero-quote-line\{display:contents\}/);
 assert.match(css,/\.quote-ribbon-text,\.hero-quote-text\{flex:1 1 240px[^}]*font-size:clamp\(\.92rem,4vw,1\.05rem\)!important;line-height:1\.55!important/);
 assert.match(css,/\.quote-ribbon-author,\.hero-quote-author\{display:inline-block;width:auto/);
});
