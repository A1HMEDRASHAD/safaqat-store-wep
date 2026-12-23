/* ============================================================================
 * Service Worker — دار صفقات كتابية للنشر والتوزيع (PWA)
 * يدعم تثبيت تطبيق الويب، منع تضارب الإصدارات عند التحديث، والعمل السلس على الشبكات الضعيفة
 * ========================================================================== */

const CACHE_NAME = "safaqat-store-v52-author1";
const NETWORK_TIMEOUT_MS = 3500;

const SHELL_FILES = [
  "./",
  "./index.html",
  "./privacy.html",
  "./shipping.html",
  "./returns.html",
  "./terms.html",
  "./delete-account.html",
  "./manifest.json?v=20261216qa1",
  "./css/sfq-tokens.css?v=20261221aq1",
  "./css/variables.css?v=20261221aq1",
  "./css/layout.css?v=20261223dark1",
  "./css/components.css?v=20261223author1",
  "./css/quote.css?v=20261223dark1",
  "./css/editorial-sanctuary.css?v=20261223dark1",
  "./css/store-redesign.css?v=20261223dark1",
  "./css/smart-banner.css?v=20261221sec1",
  "./css/store-search.css?v=20261223dark1",
  "./js/smart-banner.js?v=20261221aq1",
  "./js/i18n.js?v=20261221aq2"
];

/* مسارات يجب تجاوز الكاش فيها دائماً لضمان سلامة الربط والفهرسة */
const BYPASS_PATHS = [
  "/.well-known/",
  "/robots.txt",
  "/sitemap.xml"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          SHELL_FILES.map((url) =>
            cache.add(new Request(url, { cache: "reload" }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function shouldBypass(pathname) {
  return BYPASS_PATHS.some((prefix) => pathname.includes(prefix));
}

function isCodeOrDoc(req, pathname) {
  return (
    req.mode === "navigate" ||
    pathname.endsWith(".html") ||
    pathname.endsWith(".js") ||
    pathname.endsWith(".css") ||
    pathname.endsWith("/manifest.json")
  );
}

/**
 * الشبكة أولاً مع مهلة ذكية عند وجود نسخة مخبأة:
 * يضمن وصول التحديثات فوراً بدون تعارض بين ملفات JS/CSS،
 * وإذا كانت الشبكة ضعيفة أو مقطوعة يعود فوراً للنسخة المخبأة.
 */
async function networkFirstWithSmartFallback(req, isNavigation) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req) || (isNavigation ? await cache.match("./index.html") : null);

  const networkFetch = fetch(req).then((res) => {
    if (res && res.status === 200 && res.type === "basic") {
      cache.put(req, res.clone()).catch(() => {});
    }
    return res;
  });

  if (!cached) {
    return networkFetch.catch(() =>
      isNavigation ? cache.match("./index.html") : Response.error()
    );
  }

  return new Promise((resolve) => {
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(cached);
      }
    }, NETWORK_TIMEOUT_MS);

    networkFetch
      .then((res) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(res);
        }
      })
      .catch(() => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(cached);
        }
      });
  });
}

/**
 * للصور والأيقونات الثابتة: عرض فوري من الكاش مع تحديث صامت في الخلفية
 */
async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req);

  const networkPromise = fetch(req)
    .then((res) => {
      if (res && res.status === 200 && res.type === "basic") {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    })
    .catch(() => cached);

  return cached || networkPromise;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (shouldBypass(url.pathname)) return;

  if (isCodeOrDoc(req, url.pathname)) {
    event.respondWith(networkFirstWithSmartFallback(req, req.mode === "navigate"));
    return;
  }

  event.respondWith(staleWhileRevalidate(req));
});
