/**
 * Curiosa service worker.
 *
 * Caching strategy:
 *  - /                 (index.html)        : network-first  (so updates land)
 *  - /css/*, /js/*, /icons/*, manifest     : cache-first    (revalidate in bg)
 *  - /stories/index.json                   : stale-while-revalidate
 *  - /stories/{id}.json                    : cache-first    (immutable)
 *  - everything else                       : network only
 *
 * Bump CACHE_VERSION whenever you change the SW logic or want to evict the
 * shell. Story caches use date-versioned names so they survive app updates.
 */
const CACHE_VERSION = "v16";
const SHELL_CACHE   = `curiosa-shell-${CACHE_VERSION}`;
const STORY_CACHE   = "curiosa-stories";
const MANIFEST_CACHE = "curiosa-manifest";
const ASSET_VERSION = "20260429l";

const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  `/css/reset.css?v=${ASSET_VERSION}`,
  `/css/theme.css?v=${ASSET_VERSION}`,
  `/css/layout.css?v=${ASSET_VERSION}`,
  `/css/components.css?v=${ASSET_VERSION}`,
  `/css/article.css?v=${ASSET_VERSION}`,
  `/css/animations.css?v=${ASSET_VERSION}`,
  `/js/api.js?v=${ASSET_VERSION}`,
  `/js/storage.js?v=${ASSET_VERSION}`,
  `/js/ui.js?v=${ASSET_VERSION}`,
  `/js/article.js?v=${ASSET_VERSION}`,
  `/js/reader.js?v=${ASSET_VERSION}`,
  `/js/install.js?v=${ASSET_VERSION}`,
  `/js/app.js?v=${ASSET_VERSION}`,
  "/icons/icon.svg",
  "/icons/icon-maskable.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("curiosa-shell-") && k !== SHELL_CACHE)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

// ── Fetch handler ─────────────────────────────────────────────────────────
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Story manifest — stale-while-revalidate
  if (url.pathname === "/stories/index.json") {
    event.respondWith(staleWhileRevalidate(req, MANIFEST_CACHE));
    return;
  }

  // Individual stories — cache-first (immutable content)
  if (url.pathname.startsWith("/stories/") && url.pathname.endsWith(".json")) {
    event.respondWith(cacheFirst(req, STORY_CACHE));
    return;
  }

  // Root and index.html — network-first so updates land immediately
  if (url.pathname === "/" || url.pathname === "/index.html") {
    event.respondWith(networkFirst(req, SHELL_CACHE));
    return;
  }

  // App shell assets — cache-first (versioned URLs, immutable)
  if (
    url.pathname.startsWith("/css/") ||
    url.pathname.startsWith("/js/")  ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(cacheFirst(req, SHELL_CACHE));
    return;
  }

  // Default: just fetch from network.
});

// ── Cache strategies ──────────────────────────────────────────────────────
async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const fresh = await fetch(req);
    if (fresh && fresh.ok) cache.put(req, fresh.clone());
    return fresh;
  } catch (e) {
    const cached = await cache.match(req);
    if (cached) return cached;
    throw e;
  }
}

async function cacheFirst(req, cacheName) {
  const cache  = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  const fresh = await fetch(req);
  if (fresh && fresh.ok) cache.put(req, fresh.clone());
  return fresh;
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fetchPromise = fetch(req).then((res) => {
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return cached || fetchPromise;
}
