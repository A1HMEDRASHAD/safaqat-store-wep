import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  normalizeBookAuthors, primaryAuthorLabel, allAuthorNames,
  buildAuthorCapsuleHtml, bookPublishState, isNoPriceBook
} from "../js/core/book-authors.js";

const records = [
  { id: "a1", name: "راوي الشمال", avatarUrl: "https://x.test/a1.jpg", bannerUrl: "https://x.test/b1.jpg", isVerified: true, hasLinkedEmail: true },
  { id: "a2", name: "مؤلف ثانٍ", avatarUrl: "https://x.test/a2.jpg", bannerUrl: "https://x.test/b2.jpg" },
  { id: "a3", name: "مؤلف ثالث", bannerUrl: "https://x.test/b3.jpg" }
];
const groupBook = { authors: [{ id: "a1", name: "راوي الشمال" }, { id: "a2", name: "مؤلف ثانٍ" }, { id: "a3", name: "مؤلف ثالث" }], authorId: "a1", authorName: "راوي الشمال" };

test("أول مؤلف هو الرئيسي والبقية وآخرون", () => {
  const list = normalizeBookAuthors(groupBook, records);
  assert.equal(list[0].primary, true);
  assert.equal(list[1].primary, false);
  assert.equal(primaryAuthorLabel(groupBook, records), "راوي الشمال وآخرون");
  assert.deepEqual(allAuthorNames(groupBook), ["راوي الشمال", "مؤلف ثانٍ", "مؤلف ثالث"]);
});

test("كتاب قديم بمؤلف واحد يبقى باسمه وحده", () => {
  const old = { authorId: "a1", authorName: "راوي الشمال" };
  assert.equal(primaryAuthorLabel(old, records), "راوي الشمال");
  const html = buildAuthorCapsuleHtml(old, { records });
  assert.ok(!html.includes("وآخرون"));
  assert.ok(!html.includes("author-capsule-layer"));
});

test("الكبسولة بخلفية الرئيسي وخلفها خلفيات البقية متراكبة", () => {
  const html = buildAuthorCapsuleHtml(groupBook, { records, href: "/author/a1" });
  assert.ok(html.includes("راوي الشمال وآخرون"));
  assert.ok(html.includes("b1.jpg")); // خلفية الرئيسي وجه الكبسولة
  assert.ok(html.includes("b2.jpg") && html.includes("b3.jpg")); // طبقات خلفه
  assert.equal((html.match(/author-capsule-layer/g) || []).length, 2);
  assert.ok(html.includes("+2"));
  assert.ok(html.includes("verified-crimson")); // توثيق صارم للرئيسي
  assert.ok(html.includes("كل المؤلفين")); // لا يضيع أحد في العنوان
});

test("تكرار المؤلف لا يتكرر في المجموعة", () => {
  const dup = { authors: [{ id: "a1", name: "راوي الشمال" }, { id: "a1", name: "راوي الشمال" }] };
  assert.equal(normalizeBookAuthors(dup).length, 1);
  assert.equal(primaryAuthorLabel(dup), "راوي الشمال");
});

test("قريبًا وللاطلاع فقط بلا سعر، والقديم يشتق من published", () => {
  assert.equal(isNoPriceBook({ publishState: "coming_soon", published: true }), true);
  assert.equal(isNoPriceBook({ publishState: "preview_only", published: true }), true);
  assert.equal(isNoPriceBook({ publishState: "published", published: true }), false);
  assert.equal(bookPublishState({ published: false }), "draft");
  assert.equal(bookPublishState({}), "published");
});

test("تكامل الموقع: بطاقة وصفحة كتاب بلا شراء لقريبًا/للاطلاع فقط", () => {
  const card = readFileSync(new URL("../js/modules/home-view.js", import.meta.url), "utf8");
  assert.ok(card.includes("buildAuthorCapsuleHtml"));
  assert.ok(card.includes("const canBuyPaper = !noPrice"));
  const detail = readFileSync(new URL("../js/modules/book-detail.js", import.meta.url), "utf8");
  assert.ok(detail.includes("buildAuthorCapsuleHtml"));
  assert.ok(detail.includes("المؤلف الرئيسي"));
  assert.ok(detail.includes("const canReadDigital = !noPrice"));
  const bundle = readFileSync(new URL("../js/core/bundle-logic.js", import.meta.url), "utf8");
  assert.ok(bundle.includes('book.publishState === "coming_soon"'));
});
