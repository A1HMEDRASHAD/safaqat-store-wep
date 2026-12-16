import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBundleIds,
  serverAutoBundleHref,
  serverBundleHref,
  autoBundlePageHref,
  storedBundlePageHref,
  serverBookHref,
  bookHref,
  authorHref,
  normalizeSiteUrl
} from "../js/core/links.js";

test("auto bundle share link is stable and dot-separated on the API origin", () => {
  assert.equal(
    serverAutoBundleHref(["b1", "b2", "b3"]),
    "https://api.safaqatkitabiya.com/bundle/auto/b1.b2.b3"
  );
  // نفس التشكيلة بفراغات/تكرار تعطي نفس الرابط الثابت
  assert.equal(
    serverAutoBundleHref(" b1, b2 ,b1,b3 "),
    "https://api.safaqatkitabiya.com/bundle/auto/b1.b2.b3"
  );
  assert.equal(
    serverAutoBundleHref(["a/b", "c d"]),
    "https://api.safaqatkitabiya.com/bundle/auto/a%2Fb.c%20d"
  );
});

test("stored bundle share link uses the bundle id on the API origin", () => {
  assert.equal(
    serverBundleHref("bundle-1"),
    "https://api.safaqatkitabiya.com/bundle/bundle-1"
  );
  assert.equal(
    serverBundleHref("a/b"),
    "https://api.safaqatkitabiya.com/bundle/a%2Fb"
  );
});

test("bundle page hrefs open inside the SPA with ids or id", () => {
  assert.equal(autoBundlePageHref(["b1", "b2", "b3"]), "?p=bundle&ids=b1,b2,b3");
  assert.equal(autoBundlePageHref("b1, b2,b1"), "?p=bundle&ids=b1,b2");
  assert.equal(storedBundlePageHref("bundle-1"), "?p=bundle&id=bundle-1");
  assert.deepEqual(parseBundleIds(" b1,,b2,b1, "), ["b1", "b2"]);
  assert.deepEqual(parseBundleIds(null), []);
});

test("existing book and author share links are unchanged", () => {
  assert.equal(serverBookHref("book-1"), "https://api.safaqatkitabiya.com/book/book-1");
  assert.equal(bookHref("book-1"), "?p=book&id=book-1");
  assert.equal(authorHref("author-1"), "?p=author&id=author-1");
});

test("canonical normalization keeps bundle params and drops tracking", () => {
  assert.equal(
    normalizeSiteUrl("https://www.safaqatkitabiya.com/?p=bundle&ids=b1,b2&utm_source=x&fbclid=y"),
    "https://safaqatkitabiya.com/?p=bundle&ids=b1%2Cb2"
  );
  assert.equal(
    normalizeSiteUrl("https://safaqatkitabiya.com/?p=bundle&id=bundle-1&utm_medium=share"),
    "https://safaqatkitabiya.com/?p=bundle&id=bundle-1"
  );
});
