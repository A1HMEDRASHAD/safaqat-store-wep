import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("index.html و sw.js: تطابق تام لاستعلامات CSS وتسجيل وحيد للـ Service Worker", () => {
  const html = read("index.html");
  const sw = read("sw.js");
  const app = read("js/app.js");

  const cssLinks = [...html.matchAll(/href="(\.\/css\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(cssLinks.some((u) => u.includes("sfq-tokens.css")), "sfq-tokens.css loaded");
  assert.ok(cssLinks.some((u) => u.includes("store-redesign.css")), "store-redesign.css loaded");
  assert.ok(cssLinks.at(-1).includes("store-redesign.css"), "store-redesign.css must be loaded last");
  for (const href of cssLinks) {
    assert.ok(sw.includes(`"${href}"`), `sw.js SHELL_FILES missing exact CSS ref: ${href}`);
  }

  assert.equal((html.match(/serviceWorker\.register/g) || []).length, 0, "no inline SW registration in index.html");
  assert.equal((app.match(/serviceWorker\.register/g) || []).length, 1, "single SW registration in app.js");
  assert.match(html, /<script defer src="https:\/\/unpkg\.com\/lucide@0\.563\.0\/dist\/umd\/lucide\.min\.js"><\/script>/);
  assert.match(html, /family=Amiri/);
  assert.match(html, /id="btn-store-theme"/);
  assert.match(html, /safaqat_store_theme_v1/);
});

test("توحيد عنوان الجسر إلى api.safaqatkitabiya.com وإزالة no-store القسري عن الكاش العام", () => {
  const bridge = read("js/core/bridge-client.js");
  const shippingHtml = read("shipping.html");
  const store = read("js/core/store.js");
  const app = read("js/app.js");

  assert.ok(!bridge.includes("workers.dev"), "bridge-client must not use workers.dev");
  assert.ok(bridge.includes("https://api.safaqatkitabiya.com"));
  assert.ok(!shippingHtml.includes("workers.dev"), "shipping.html must not use workers.dev");
  assert.ok(shippingHtml.includes("https://api.safaqatkitabiya.com/shipping/config"));
  assert.ok(!/shipping\/config",\s*\{\s*cache:\s*"no-store"/.test(shippingHtml));
  assert.ok(!/FEATURES_URL,\s*\{\s*cache:\s*"no-store"/.test(store));
  assert.ok(!/CATALOG_URL,\s*\{\s*cache:\s*"no-store"/.test(store));
  assert.ok(!/quotes\.json",\s*\{\s*cache:\s*"no-store"/.test(app));
  assert.ok(!/payments\/config",\s*\{\s*cache:\s*"no-store"/.test(bridge));
});

test("أمان وخصوصية: عدم مسح المفضلة عند فشل الشبكة، عزل المساعد، وحماية PDF/البانر", () => {
  const store = read("js/core/store.js");
  const assistant = read("js/modules/assistant-view.js");
  const hub = read("js/modules/account-hub.js");
  const ui = read("js/core/ui.js");
  const authors = read("js/modules/authors-view.js");
  const avatar = read("js/core/author-avatar.js");

  // لا كتابة favorites: [] عندما يفشل getDoc ويعيد null
  assert.match(store, /if \(!userSnap\)/);
  assert.match(store, /else if \(!userSnap\.exists\(\)\)/);

  // توثيق /ai/chat وعزل CONSENT_KEY وتصفية الخروج
  assert.match(assistant, /headers\.Authorization = `Bearer \$\{token\}`/);
  assert.match(assistant, /export function resetAssistantSessionState/);
  assert.match(assistant, /consentKeyForUser\(\)/);
  assert.match(hub, /resetAssistantSessionState\(\)/);
  assert.match(hub, /clearPendingPaymentSession\(\)/);

  // تعقيم ألوان قالب PDF وعدم حقن CSS عبر bannerUrl
  assert.match(ui, /function safeHexColor/);
  assert.ok(!authors.includes("background:url("), "author banner must use <img>, not CSS url()");
  assert.ok(!avatar.includes("http?:\\/\\/"), "author-avatar safeImg must enforce https://");
});

test("إصلاح الأعطال الوظيفية: سطر الشحن الدائم، إغلاق بحث المناطق، ومنع الاهتزاز", () => {
  const hub = read("js/modules/account-hub.js");
  const home = read("js/modules/home-view.js");
  const detail = read("js/modules/book-detail.js");

  // سطر الشحن خارج شرط الخصم
  const shipIdx = hub.indexOf('<span class="text-muted">الشحن:');
  assert.ok(shipIdx > 0);
  const blockBefore = hub.slice(shipIdx - 220, shipIdx);
  assert.ok(blockBefore.includes('` : ""}'), "shipping line must sit outside discount conditional");

  // bindZoneSearch بلا { once: true }
  const zoneClose = hub.slice(hub.indexOf("onOutsidePointerDown"), hub.indexOf("onOutsidePointerDown") + 320);
  assert.ok(!zoneClose.includes("once: true"));

  // صفر navigator.vibrate
  assert.ok(!home.includes("navigator.vibrate"));
  assert.ok(!detail.includes("navigator.vibrate"));
});

test("هوية Garnet الورقية والوضع الداكن الدافئ وإزالة blur عن بطاقات التمرير", () => {
  const css = read("css/store-redesign.css");
  const manifest = JSON.parse(read("manifest.json"));

  assert.equal(manifest.background_color, "#FBF7F2");
  assert.equal(manifest.theme_color, "#C4324B");
  assert.match(css, /#C4324B/);
  assert.match(css, /#A3243A/);
  assert.match(css, /#FBF7F2/);
  assert.match(css, /#211417/);
  assert.match(css, /#140E10/);
  assert.match(css, /#1F1619/);
  assert.match(css, /#F5ECE6/);
  assert.match(css, /#EC6B7E/);
  assert.match(css, /:root\[data-sfq-theme="dark"\]/);
  assert.match(css, /backdrop-filter:\s*none\s*!important/);
  assert.match(css, /--r-media:\s*12px/);
  assert.match(css, /--r-control:\s*16px/);
  assert.match(css, /--r-card:\s*22px/);
  assert.match(css, /--r-prominent:\s*26px/);
  assert.match(css, /border-radius:\s*9999px\s*!important/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);

  for (const page of ["privacy.html", "delete-account.html", "shipping.html", "returns.html", "terms.html"]) {
    const html = read(page);
    assert.ok(!html.includes("#C62828"), `${page} still contains old red #C62828`);
    assert.ok(!html.includes("TODO:"), `${page} still contains TODO comment`);
    assert.match(html, /#C4324B/);
    assert.match(html, /data-sfq-theme="dark"/);
  }
});

test("الأداء وSEO والفهرسة وحماية الميزات القائمة", () => {
  const authors = read("js/modules/authors-view.js");
  const home = read("js/modules/home-view.js");
  const app = read("js/app.js");
  const detail = read("js/modules/book-detail.js");
  const hub = read("js/modules/account-hub.js");
  const physics = read("js/core/physics.js");
  const sitemap = read("sitemap.xml");
  const robots = read("robots.txt");
  const subs = read("js/modules/subscriptions-view.js");
  const indexHtml = read("index.html");

  // إزالة المسح الكامل لـ books في صفحة المؤلفين وتأجيل الاستعلامات بالرئيسية
  assert.ok(!authors.includes('getDocs(collection(db, "books"))'));
  assert.ok(!home.includes("Promise.all([ensureBundles(), ensureEvents(), ensureDistributors()])"));

  // تقليص استطلاع الميزات وإيقافه في التبويب المخفي + سقوف limit()
  assert.match(app, /FEATURE_POLL_INTERVAL_MS = 120000/);
  assert.match(app, /if \(document\.hidden\) return;/);
  assert.match(detail, /where\("bookId", "==", book\.id\), limit\(50\)/);
  assert.match(hub, /where\("userId", "==", Store\.user\.uid\), limit\(50\)/);
  assert.match(physics, /if \(bodies\.length === 0\) return;/);

  // SEO والفهرسة
  for (const url of ["privacy.html", "delete-account.html", "terms.html", "shipping.html", "returns.html", "?p=contracts"]) {
    assert.ok(sitemap.includes(url), `sitemap.xml missing ${url}`);
  }
  assert.match(robots, /Disallow: \/\?p=account/);
  assert.match(robots, /Disallow: \/\?p=assistant/);
  assert.match(indexHtml, /"@type": "SearchAction"/);

  // الميزات المحمية: حساب موثق إلزامي، واتساب يدوي، VIP، كوبونات، فواتير، عقود
  assert.match(hub, /Store\.user\.emailVerified === false/);
  assert.match(subs, /Store\.user\.emailVerified === false/);
  assert.match(hub, /تأكيد الطلب عبر واتساب/);
  assert.match(subs, /تأكيد ومتابعة عبر واتساب/);
  assert.match(indexHtml, /id="header-vip-crown"/);
  assert.match(indexHtml, /id="footer-contracts-link"/);
  assert.match(hub, /فاتورة PDF|buildClientOrderPdfHtml/);
  assert.match(read("js/core/features.js"), /key:\s*"contracts\.tab"[^\n]*defaultOn:\s*true/);
});
