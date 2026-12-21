import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DICT, translateText, t, formatDate, formatNumber, LANG_STORAGE_KEY } from "../js/i18n.js";
import {
  LITERARY_QUOTES, quoteTextFor, quoteAuthorFor, normalizeQuote, mergeQuotes,
  parseQuotesPayload, parseRotationSeconds, readCachedQuotes, writeCachedQuotes,
  refreshQuotes, buildTasteProfile, scoreQuote, orderQuotes, quoteHash
} from "../js/modules/quote-bar.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("dictionary is large and every entry has en+tr", () => {
  const keys = Object.keys(DICT);
  assert.ok(keys.length >= 1000, `dict size ${keys.length}`);
  for (const k of keys) {
    assert.equal(DICT[k].length, 2, k);
    assert.ok(DICT[k][0] && DICT[k][1], k);
  }
});

test("translateText: en/tr, longest phrase first, Arabic boundaries", () => {
  assert.equal(translateText("أضف للسلة", "en"), "Add to cart");
  assert.equal(translateText("أضف للسلة", "tr"), "Sepete ekle");
  assert.equal(translateText("أضف للسلة", "ar"), "أضف للسلة");
  // longest phrase wins over its parts
  assert.match(translateText("المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أولاً.", "en"),
    /registered account holders only\. Sign in first\./);
  // embedded external title stays untouched
  assert.equal(translateText("تمت إضافة «يمنستان» إلى السلة.", "en"), "Added “يمنستان” to the cart.");
  // short word does not corrupt a longer Arabic word
  assert.ok(!translateText("منطقة التوصيل *", "en").includes("from"));
  assert.equal(t("بحث ذكي", "tr"), "Akıllı arama");
});

test("Intl date/number helpers follow language", () => {
  assert.match(formatDate("2026-12-21", undefined, "en"), /2026/);
  assert.match(formatDate("2026-12-21", undefined, "tr"), /Ara/);
  assert.equal(formatNumber(1234.5, undefined, "en"), "1,234.5");
  assert.equal(formatDate(null, undefined, "en"), "—");
});

test("index wires i18n before app, persists saad-lang, cache bumped", () => {
  const html = read("../index.html");
  assert.ok(html.indexOf("js/i18n.js") < html.indexOf("js/app.js"));
  assert.ok(html.includes("saad-lang"));
  assert.equal(LANG_STORAGE_KEY, "saad-lang");
  const i18n = read("../js/i18n.js");
  for (const x of ["MutationObserver",
    '"placeholder", "title", "aria-label", "alt"', "documentElement.dir", "data-i18n-skip"])
    assert.ok(i18n.includes(x), x);
  assert.match(read("../sw.js"), /safaqat-store-v45-nf1/);
});

test("store is Arabic only: no language picker, Arabic RTL forced", () => {
  const i18n = read("../js/i18n.js"), html = read("../index.html");
  assert.ok(i18n.includes('lang = "ar"; /* المتجر عربي فقط */'));
  assert.ok(i18n.includes("لا منتقي لغة في المتجر"));
  assert.ok(!i18n.includes("makeSwitcher(\"saad-lang-header\")"));
  assert.ok(html.includes("localStorage.setItem('saad-lang','ar')"));
  assert.ok(html.includes("document.documentElement.dir='rtl'"));
  assert.ok(!html.includes("dir='ltr'"));
});

test("assistant sends language to /ai/chat and localizes local strings", () => {
  const s = read("../js/modules/assistant-view.js");
  assert.ok(s.includes("language: getLanguage()"));
  assert.ok(s.includes("reply only in this language"));
  assert.ok(s.includes("pushAssistant(aiReply, [], [], [], { raw: true })"));
  assert.ok(s.includes("text: raw ? text : t(text)"));
});

test("quotes: textEn/textTr by language, dictionary seed, Arabic fallback", () => {
  for (const q of LITERARY_QUOTES) {
    assert.ok(q.textEn && q.textTr, q.text);
    assert.equal(quoteTextFor(q, "en"), q.textEn);
    assert.equal(quoteTextFor(q, "tr"), q.textTr);
    assert.equal(quoteTextFor(q, "ar"), q.text);
  }
  assert.equal(quoteAuthorFor(LITERARY_QUOTES[3], "en"), "Cicero");
  const bare = { text: "غرفة بلا كتب كجسد بلا روح.", author: "شيشرون" };
  assert.match(quoteTextFor(bare, "en"), /body without a soul/); // dict seed
  const unknown = { text: "اقتباس خارجي غير مترجم", author: "كاتب" };
  assert.equal(quoteTextFor(unknown, "en"), unknown.text); // Arabic fallback
  assert.equal(quoteAuthorFor(unknown, "tr"), "كاتب");
});

test("quotes: normalize/merge/payload keep source, tags, categories, rotationSeconds", () => {
  const q = normalizeQuote({ text: " ن ", author: "أ", textEn: "T", tags: ["رواية"], categories: ["أدب"], source: "كتاب", verified: true });
  assert.deepEqual([q.text, q.textEn, q.tags, q.categories, q.source], ["ن", "T", ["رواية"], ["أدب"], "كتاب"]);
  assert.equal(normalizeQuote({ text: " " }), null);
  const payload = parseQuotesPayload({
    rotationSeconds: 45,
    quotes: [
      { text: "سحابي", author: "م", verified: true, textTr: "Bulut", tags: ["شعر"] },
      { text: "غير موثق", verified: false }
    ]
  });
  assert.equal(payload.rotationSeconds, 45);
  assert.ok(payload.quotes.some((x) => x.text === "سحابي" && x.textTr === "Bulut"));
  assert.ok(!payload.quotes.some((x) => x.text === "غير موثق"));
  assert.equal(parseRotationSeconds({ settings: { quotes: { rotationSeconds: 90 } } }), 90);
  assert.equal(parseRotationSeconds({ rotationSeconds: 5 }), null);
  assert.equal(parseRotationSeconds({}), null);
  assert.equal(mergeQuotes([{ text: "أ" }], [{ text: "أ" }, { text: "ب" }]).length, 2);
});

test("quotes: offline cache round-trip and cloud refresh with fallback", async () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  writeCachedQuotes([{ text: "محلي", author: "م", verified: true }], 60, storage);
  const cached = readCachedQuotes(storage);
  assert.equal(cached.rotationSeconds, 60);
  assert.ok(cached.quotes.some((q) => q.text === "محلي"));
  assert.ok(cached.quotes.length > 1); // seeds merged

  const cloud = await refreshQuotes({
    storage,
    fetchFn: async () => ({ ok: true, json: async () => ({ rotationSeconds: 30, quotes: [{ text: "جديد", verified: true }] }) })
  });
  assert.equal(cloud.source, "cloud");
  assert.equal(cloud.rotationSeconds, 30);
  assert.ok(cloud.quotes.some((q) => q.text === "جديد"));

  const offline = await refreshQuotes({ storage, fetchFn: async () => { throw new Error("offline"); } });
  assert.equal(offline.source, "cache");
  assert.ok(offline.quotes.some((q) => q.text === "جديد")); // last cloud batch survives offline
});

test("smart quotes: taste from favourites/cart/categories, no-repeat bag", () => {
  const books = [
    { id: "1", category: "رواية", tags: ["حب"], authorName: "أ" },
    { id: "2", category: "شعر", tags: [], authorName: "ب" }
  ];
  const taste = buildTasteProfile({ books, favorites: new Set(["1"]), cart: [{ id: "2" }] });
  assert.ok(taste.categories["رواية"] > taste.categories["شعر"]); // favourites weigh more
  const novelQuote = { text: "ق1", tags: ["رواية", "حب"] };
  const poetryQuote = { text: "ق2", categories: ["شعر"] };
  assert.ok(scoreQuote(novelQuote, taste) > scoreQuote(poetryQuote, taste));
  assert.equal(scoreQuote(novelQuote, null), 0);

  const quotes = Array.from({ length: 10 }, (_, i) => ({ text: `اقتباس ${i}` }));
  let seed = 42; const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const bag = orderQuotes(quotes, taste, [], rand);
  assert.equal(new Set(bag.map((q) => q.text)).size, 10); // no repeats in a bag
  const seen = bag.slice(0, 9).map((q) => quoteHash(q.text));
  const nextBag = orderQuotes(quotes, taste, seen, rand);
  assert.equal(nextBag.length, 1); // seen excluded while alternatives remain
  assert.equal(nextBag[0].text, bag[9].text);
});
