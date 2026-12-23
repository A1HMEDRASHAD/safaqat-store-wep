import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/* حارس شارة التوثيق الصارمة: isVerified===true وبريد مرتبط معاً،
 * وأي شرط ناقص = لا شارة أبداً في بطاقة/صفحة/تعليق/بحث. */

function jsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? jsFiles(path) : entry.name.endsWith(".js") ? [path] : [];
  });
}

const FORBIDDEN = [
  /isVerified\s*\|\|/,
  /\|\|\s*Boolean\([^)]*linkedEmail/,
  /\|\|\s*[a-zA-Z_.]*linkedEmail\b/,
  /isVerifiedAuthor\s*\|\|/,
  /\|\|\s*[a-zA-Z_.]*authorVerified\s*===/,
  /verified\s*!==\s*false/,
  /verified-badge/,
  /verified-label/
];

test("guard: no OR verification or legacy badge shape anywhere in store js/css", () => {
  for (const file of [...jsFiles("js"), "css/components.css", "css/store-redesign.css"]) {
    const source = readFileSync(file, "utf8");
    for (const pattern of FORBIDDEN) {
      assert.doesNotMatch(source, pattern, `${file} matches forbidden ${pattern}`);
    }
  }
});

test("guard: every badge call site is gated by the strict helper", () => {
  for (const file of jsFiles("js")) {
    if (file.endsWith("core/ui.js")) continue; // تعريف الشارة نفسه
    for (const line of readFileSync(file, "utf8").split("\n")) {
      if (!line.includes("verifiedBadgeHtml(")) continue;
      assert.match(
        line,
        /((isStrictlyVerifiedAuthor|isBookAuthorVerified|isVerifiedBookAuthor)\([^)]*\)|verified|authorVerified|reviewerIsVerifiedAuthor|repVer)\s*\?/,
        `${file}: ungated badge: ${line.trim()}`
      );
    }
  }
});

test("guard: strict helper requires both conditions and crimson shape is canonical", () => {
  const helper = readFileSync("js/core/public-book.js", "utf8");
  assert.match(helper, /author\.isVerified === true && hasLinkedEmail/);
  const ui = readFileSync("js/core/ui.js", "utf8");
  assert.match(ui, /class="verified-crimson"/);
  const css = readFileSync("css/components.css", "utf8");
  assert.match(css, /\.verified-crimson \{[^}]*color: var\(--crimson-badge\)/s);
  assert.match(css, /\.verified-crimson i,\s*\.verified-crimson svg \{[^}]*width: 16px;[^}]*fill: var\(--crimson-badge\);[^}]*color: #fff;/s);
});

test("guard: unverified author page offers light verification request with copyable message", () => {
  const view = readFileSync("js/modules/authors-view.js", "utf8");
  assert.match(view, /هل أنت هذا الكاتب؟ وثّق حسابك/);
  assert.match(view, /btn-author-verify-request/);
  assert.match(view, /\[الاسم\]/);
  assert.match(view, /\[البريد\]/);
  assert.match(view, /نسخ الرسالة/);
  assert.match(view, /navigator\.clipboard\.writeText/);
  // لا تعليمات كنترول داخلية في نافذة التشجيع
  const start = view.indexOf('container.querySelector("#btn-author-verify-request")');
  const modal = view.slice(start, view.indexOf("btn-share-author-page", start));
  assert.doesNotMatch(modal, /isVerified|linkedEmail|الكنترول/);
});
