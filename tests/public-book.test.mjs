import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  PRIVATE_BOOK_FIELDS,
  sanitizePublicBook,
  normalizePublicAuthor,
  authorForPublicCache,
  isStrictlyVerifiedAuthor
} from "../js/core/public-book.js";

const PRIVATE_VALUES = {
  ebookKey: "private/key.epub",
  ebookUrl: "https://example.invalid/private.epub",
  authorEmail: "author@example.invalid"
};

function assertNoPrivateFields(book) {
  for (const field of PRIVATE_BOOK_FIELDS) {
    assert.equal(field in book, false, `${field} must not enter public book state`);
  }
  const serialized = JSON.stringify(book);
  for (const value of Object.values(PRIVATE_VALUES)) {
    assert.equal(serialized.includes(value), false, "private value leaked into public book");
  }
}

test("sanitizePublicBook strips ebookKey/ebookUrl/authorEmail from a Firestore snapshot", () => {
  const book = sanitizePublicBook({
    id: "b1",
    data: () => ({ title: "كتاب", authorId: "a1", availability: "both", ...PRIVATE_VALUES })
  });
  assertNoPrivateFields(book);
  assert.equal(book.id, "b1");
  assert.equal(book.authorId, "a1");
  // availability وحده لا يثبت رفع ملف القراءة
  assert.equal(book.hasEbook, false);
  assert.equal(book.hasDigitalCopy, false);
});

test("sanitizePublicBook strips private fields from plain catalog/cache objects", () => {
  const book = sanitizePublicBook({ id: "b2", title: "كتاب", hasEbook: true, ...PRIVATE_VALUES });
  assertNoPrivateFields(book);
  assert.equal(book.hasEbook, true);
  assert.equal(book.hasDigitalCopy, true);
});

test("hasEbook/hasDigitalCopy derive only from explicit file proof, never availability", () => {
  // hasEbook الصريح يغلب availability في الاتجاهين
  assert.equal(sanitizePublicBook({ id: "x", hasEbook: false, availability: "both" }).hasDigitalCopy, false);
  assert.equal(sanitizePublicBook({ id: "x", hasEbook: true, availability: "paper_only" }).hasEbook, true);
  // بلا hasEbook: availability قصد تنسيق فقط، الملف غير مثبت
  assert.equal(sanitizePublicBook({ id: "x", availability: "ebook_only" }).hasEbook, false);
  assert.equal(sanitizePublicBook({ id: "x", availability: "both" }).hasEbook, false);
  assert.equal(sanitizePublicBook({ id: "x", availability: "paper_only" }).hasEbook, false);
  // بلا أي دليل عام: لا نسخة رقمية، حتى لو وُجد مفتاح خاص في المصدر
  const legacy = sanitizePublicBook({ id: "x", ...PRIVATE_VALUES });
  assert.equal(legacy.hasEbook, false);
  assert.equal(legacy.hasDigitalCopy, false);
  assertNoPrivateFields(legacy);
});

test("author badge is strict AND: isVerified===true and linkedEmail together", () => {
  // الشرطان معاً فقط
  const both = normalizePublicAuthor({ id: "a1", name: "مؤلف", isVerified: true, linkedEmail: "a@example.invalid" });
  assert.equal(both.isVerified, true);
  assert.equal(isStrictlyVerifiedAuthor(both), true);
  const cached = authorForPublicCache(both);
  assert.equal(cached.isVerified, true);
  assert.equal(cached.hasLinkedEmail, true);
  assert.equal("linkedEmail" in cached, false);
  assert.equal(JSON.stringify(cached).includes("a@example.invalid"), false);
  assert.equal(isStrictlyVerifiedAuthor(cached), true);
  // أي شرط ناقص = لا شارة أبداً
  for (const partial of [
    { id: "a2", isVerified: true },
    { id: "a3", isVerified: true, linkedEmail: "  " },
    { id: "a4", linkedEmail: "a@example.invalid" },
    { id: "a5", isVerified: false, linkedEmail: "a@example.invalid" },
    { id: "a6" },
    { id: "a7", isVerified: "true", linkedEmail: "a@example.invalid" }
  ]) {
    assert.equal(normalizePublicAuthor(partial).isVerified, false, JSON.stringify(partial));
    assert.equal(isStrictlyVerifiedAuthor(partial), false, JSON.stringify(partial));
  }
  // علم كتاب واحد لا يكفي
  assert.equal(sanitizePublicBook({ id: "b", authorVerified: true }).authorVerified, false);
  assert.equal(sanitizePublicBook({ id: "b", authorHasLinkedEmail: true }).authorVerified, false);
  assert.equal(
    sanitizePublicBook({ id: "b", authorVerified: true, authorHasLinkedEmail: true }).authorVerified,
    true
  );
});

/* حارس مصدر: يمنع عودة الحقول الخاصة إلى حالة الكتاب العامة أو كتابتها في books.
 * الاستثناء الوحيد: authorEmail في account-hub داخل author_snippets (مقتطفات
 * المؤلف، ليست وثيقة كتاب) وذكر الحقول داخل public-book.js نفسه للتنقية. */
function jsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? jsFiles(path) : entry.name.endsWith(".js") ? [path] : [];
  });
}

test("guard: no module reads book.authorEmail or touches ebookKey/ebookUrl", () => {
  for (const file of jsFiles("js")) {
    const source = readFileSync(file, "utf8");
    assert.equal(/\.authorEmail\b/.test(source), false, `${file} reads .authorEmail`);
    if (!file.endsWith("public-book.js")) {
      assert.equal(/\bebookKey\b|\bebookUrl\b/.test(source), false, `${file} references ebookKey/ebookUrl`);
      if (!file.endsWith("account-hub.js")) {
        assert.equal(/\bauthorEmail\b/.test(source), false, `${file} references authorEmail`);
      }
    }
  }
});

test("guard: authorEmail is written only to author_snippets, never to books", () => {
  const hub = readFileSync("js/modules/account-hub.js", "utf8");
  const writes = [...hub.matchAll(/authorEmail\s*:/g)];
  assert.equal(writes.length, 1);
  const context = hub.slice(Math.max(0, writes[0].index - 300), writes[0].index);
  assert.match(context, /collection\(db, "author_snippets"\)/);
  assert.doesNotMatch(context, /"books"/);

  for (const file of jsFiles("js")) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/(?:addDoc|setDoc|updateDoc)\(\s*(?:doc|collection)\(db, "books"[^)]*\)\s*,\s*\{([^}]*)\}/g)) {
      assert.doesNotMatch(match[1], /authorEmail|ebookKey|ebookUrl/, `${file} writes a private field to books`);
    }
  }
});

test("guard: every book fetch path routes through sanitizePublicBook", () => {
  const store = readFileSync("js/core/store.js", "utf8");
  // Firestore (أول دفعة + المزيد + كتاب واحد) وكتالوج الجسر وكاش الإقلاع/الحفظ
  assert.ok((store.match(/sanitizePublicBook/g) || []).length >= 6, "store book paths must sanitize");
  assert.match(store, /cached\.books\.map\(sanitizePublicBook\)/);
  assert.match(store, /data\.books\.map\(\(b\) => sanitizePublicBook\(/);
  const authors = readFileSync("js/modules/authors-view.js", "utf8");
  assert.match(authors, /authorBooksSnap\.docs\s*\.map\(sanitizePublicBook\)/);
  // شارة التوثيق الصارمة داخل كبسولة المؤلف الرئيسي الموحدة، لا عبر بريد الكتاب
  for (const file of ["js/modules/home-view.js", "js/modules/book-detail.js"]) {
    assert.match(readFileSync(file, "utf8"), /buildAuthorCapsuleHtml\(book/);
  }
  const capsule = readFileSync("js/core/book-authors.js", "utf8");
  assert.match(capsule, /isVerifiedBookAuthor\(primary\)/);
  assert.match(capsule, /author\?\.isVerified === true && hasEmail/);
});
