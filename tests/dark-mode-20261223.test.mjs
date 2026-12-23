import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const redesign = readFileSync(new URL("../css/store-redesign.css", import.meta.url), "utf8");

test("الليلي: المتغيرات المستخدمة في القوالب معرّفة وتنقلب", () => {
  for (const v of ["--surface", "--card-bg", "--surface-subtle", "--text", "--brand-text"]) {
    assert.ok(new RegExp(`${v}: #(FFFFFF|F3E9E2|211417|A3243A)`).test(redesign), `${v} نهاري`);
    assert.ok(new RegExp(`${v}: #(1F1619|241A1E|F5ECE6|F599A7)`).test(redesign), `${v} ليلي`);
  }
});

test("الليلي: كتلة الإصلاح الشامل موجودة", () => {
  assert.ok(redesign.includes("إصلاح الوضع الليلي الشامل"));
  assert.ok(redesign.includes(':root[data-sfq-theme="dark"] body.glass-v2 .glass-card'));
  assert.ok(redesign.includes(':root[data-sfq-theme="dark"] .zone-search-list'));
});
