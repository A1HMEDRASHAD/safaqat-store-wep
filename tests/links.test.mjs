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
  normalizeSiteUrl,
  saadBookPath,
  saadAuthorPath,
  saadAutoBundlePath,
  saadStoredBundlePath,
  saadPackagePath,
  saadSubscriptionsPath,
  saadDeepLinkUrl,
  saadOpenInAppUrl,
  normalizeSaadScheme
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

test("saad deep link paths cover book, author, bundle, package, subscriptions", () => {
  assert.equal(saadBookPath("b 1"), "book/b%201");
  assert.equal(saadAuthorPath("a1"), "author/a1");
  assert.equal(saadStoredBundlePath("bundle-1"), "bundle/bundle-1");
  assert.equal(saadAutoBundlePath(["b1", "b2", "b1"]), "bundle/b1,b2");
  assert.equal(saadPackagePath("pkg1"), "package/pkg1");
  assert.equal(saadSubscriptionsPath(), "subscriptions");
});

test("saad deep link url uses intent with fallback on Android, scheme elsewhere", () => {
  assert.equal(
    saadDeepLinkUrl("author/a1", { isAndroid: true, fallbackUrl: "https://app.safaqatkitabiya.com/" }),
    "intent://author/a1#Intent;scheme=saad;package=com.safaqatkitabiya.saad;S.browser_fallback_url=https%3A%2F%2Fapp.safaqatkitabiya.com%2F;end"
  );
  assert.equal(saadDeepLinkUrl("bundle/b1,b2"), "saad://bundle/b1,b2");
  assert.equal(normalizeSaadScheme("safaqat://"), "saad:");
  assert.equal(normalizeSaadScheme("javascript:"), "saad:");
  assert.match(
    saadOpenInAppUrl("package/p1", { deepLinkScheme: "safaqat://" }, "Mozilla Android"),
    /^intent:\/\/package\/p1#Intent;scheme=saad;/
  );
});

test("podcast/episode share + store fallback priority", async () => {
  const m = await import("../js/core/links.js");
  assert.equal(m.saadShareUrl(m.saadPodcastPath("p 1")), "https://app.safaqatkitabiya.com/podcast/p%201");
  assert.ok(m.saadOpenInAppUrl("episode/e", {googlePlayEnabled:true,googlePlayUrl:"https://play.example/app",galaxyStoreEnabled:true,galaxyStoreUrl:"https://galaxy.example/app"}, "Android").includes(encodeURIComponent("https://play.example/app")));
  assert.ok(m.saadOpenInAppUrl("episode/e", {galaxyStoreEnabled:true,galaxyStoreUrl:"https://galaxy.example/app"}, "Android").includes(encodeURIComponent("https://galaxy.example/app")));
});
