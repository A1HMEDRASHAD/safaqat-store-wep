import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sanitizePublicBook, isReadingFileMissing } from "../js/core/public-book.js";

test("availability alone is not proof a reading file was uploaded", () => {
  for (const availability of ["both", "ebook_only"]) {
    const book = sanitizePublicBook({ id: "x", availability });
    assert.equal(book.hasEbook, false);
    assert.equal(isReadingFileMissing(book), true);
  }
  assert.equal(isReadingFileMissing(sanitizePublicBook({ id: "x", availability: "both", hasEbook: true })), false);
  assert.equal(isReadingFileMissing(sanitizePublicBook({ id: "x", availability: "paper_only" })), false);
});

test("book detail shows discussion label and gates every read action on the file", () => {
  const detail = readFileSync(new URL("../js/modules/book-detail.js", import.meta.url), "utf8");
  assert.match(detail, /const readingFileMissing = isReadingFileMissing\(book\);/);
  assert.match(detail, /canReadDigital = !noPrice &&\s*feature\("store\.section\.ebooks"\) && !readingFileMissing/);
  assert.match(detail, /READING_FILE_MISSING_LABEL/);
  const home = readFileSync(new URL("../js/modules/home-view.js", import.meta.url), "utf8");
  assert.match(home, /للاستعراض والمناقشة/);
});
