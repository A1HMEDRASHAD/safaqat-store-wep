import { buildSmartSuggestions } from "../js/core/search-logic.js";
import assert from "node:assert/strict";
const items = [
  { title: "معركة الظلام", tags: ["استخبارات", "اليمن"], suggestions: ["معركة الظلام", "راوي الشمال", "الروايات"], popularity: 50 },
  { title: "تشيكارا", tags: ["خيال"], suggestions: ["تشيكارا", "راوي الشمال"], popularity: 90 },
  { title: "أثر", tags: ["رعب"], suggestions: ["أثر", "أحمد رشاد أحمد"], popularity: 10 },
];
// حرف واحد: لا اقتراحات
assert.deepEqual(buildSmartSuggestions(items, "ظ"), []);
// حرفان: إكمال من داخل العنوان + هاشتاق
const s1 = buildSmartSuggestions(items, "ظلا");
assert.ok(s1.some((s) => s.text.includes("الظلام")), JSON.stringify(s1));
const s2 = buildSmartSuggestions(items, "استخ");
assert.ok(s2.some((s) => s.kind === "tag" && s.text === "استخبارات"), JSON.stringify(s2));
// مؤلف
const s3 = buildSmartSuggestions(items, "راوي");
assert.ok(s3.some((s) => s.text === "راوي الشمال"), JSON.stringify(s3));
// همزات/تاء مربوطة
const s4 = buildSmartSuggestions(items, "معركه");
assert.ok(s4.some((s) => s.text === "معركة الظلام"), JSON.stringify(s4));
// لا تكرار ولا النص نفسه
const s5 = buildSmartSuggestions(items, "راوي الشمال");
assert.ok(!s5.some((s) => s.text === "راوي الشمال"));
console.log("smart-search suggestions OK", s1, s2);

// بحث عميق ومرادفات وخصوصية الزبون
import { rankSearchItems, deepSearchText } from "../js/core/search-logic.js";
const deep = [{ title: "يمنستان", fields: [["العنوان", "يمنستان", 100], ["الوصف", deepSearchText({ title: "يمنستان", synopsis: "مدينة تحت الحصار تبحث عن بوابة", costPrice: 999, stockQty: 7, authorEmail: "x@y.z", coverUrl: "https://a/b.png" }), 22]] }];
assert.ok(rankSearchItems(deep, "حصار").length === 1, "word inside description found");
assert.ok(rankSearchItems(deep, "بوابه").length === 1, "normalized description word found");
assert.ok(!deepSearchText({ costPrice: 999, stockQty: 7, authorEmail: "x@y.z" }).includes("999"), "internal fields excluded");
assert.ok(!deepSearchText({ authorEmail: "x@y.z" }).includes("x@y.z"), "email excluded");
const syn = [{ title: "باقة القراءة", fields: [["الباقة", "باقة القراءة", 100]] }];
assert.ok(rankSearchItems(syn, "اشتراك").length === 1, "synonym اشتراك finds باقة");
const typo = [{ title: "تشيكارا", fields: [["العنوان", "تشيكارا", 100]] }];
assert.ok(rankSearchItems(typo, "تشيكارع").length === 1, "one-letter typo tolerated");
console.log("store deep search OK");
// انحدار 2026-12-23: «أثر» لا يجلب كتبًا حروفها متفرقة في الوصف
const many = [{ title: "أثر", fields: [["العنوان", "أثر", 100], ["الوصف", "رواية رعب", 22]] },
  ...Array.from({length: 50}, (_, i) => ({ title: `كتاب ${i}`, fields: [["العنوان", `كتاب ${i}`, 100], ["الوصف", "أحداث كثيرة ثم رحلة طويلة ثم نهاية مؤثرة في المدينة", 22]] }))];
assert.equal(rankSearchItems(many, "أثر", 500).length, 1, "short title search filters");
console.log("search filter regression OK");
