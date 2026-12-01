// Beach Day service worker (Kai, pwa-mobile-engineer). scripts/postbuild.mjs replaces the two placeholders
// below with the build version and the list of built files.
// - App shell: precached on install, cache-first, versioned cache, old caches deleted on activate.
// - Open-Meteo: network-first with cache fallback (the page also keeps its own copy).
// - /api/* and the console: never cached (authenticated).
// - Navigations that fail offline: cached page, else /offline.html.
const VERSION = "__BUILD_VERSION__";
const PRECACHE = /*__PRECACHE_LIST__*/ ["/", "/offline.html"];
const SHELL = `shell-${VERSION}`;
const DATA = "data-v1";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await cache.addAll(PRECACHE);
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (![SHELL, DATA].includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && (url.pathname.startsWith("/api/") || url.pathname.startsWith("/console"))) return; // network only
  if (url.hostname === "api.open-meteo.com" || url.hostname === "marine-api.open-meteo.com") {
    event.respondWith(networkFirst(req));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetch(req);
      } catch {
        const cache = await caches.open(SHELL);
        return (await cache.match(req, { ignoreSearch: true })) || (await cache.match("/offline.html")) || Response.error();
      }
    })());
    return;
  }
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});

const DATA_MAX_AGE_MS = 30 * 60 * 1000;   // fallback copies older than this are not served

// Stored copies carry x-bd-cached-at. A fallback copy is returned with x-bd-stale: 1 so the page can label it.
async function networkFirst(request) {
  const cache = await caches.open(DATA);
  try {
    const res = await fetch(request);
    if (res.ok) {
      const headers = new Headers(res.headers);
      headers.set("x-bd-cached-at", String(Date.now()));
      await cache.put(request, new Response(await res.clone().blob(), { status: res.status, statusText: res.statusText, headers }));
    }
    return res;
  } catch {
    const hit = await cache.match(request);
    if (hit) {
      const at = Number(hit.headers.get("x-bd-cached-at") || 0);
      if (Date.now() - at <= DATA_MAX_AGE_MS) {
        const headers = new Headers(hit.headers);
        headers.set("x-bd-stale", "1");
        return new Response(await hit.blob(), { status: hit.status, statusText: hit.statusText, headers });
      }
      await cache.delete(request);
    }
    return Response.error();
  }
}
