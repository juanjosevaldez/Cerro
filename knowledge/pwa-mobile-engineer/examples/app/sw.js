// Beach Day service worker: precache the shell, network-first for forecast data, never cache /api/*.
const VERSION = "v1";
const SHELL = `shell-${VERSION}`;
const DATA = `data-${VERSION}`;
const SHELL_URLS = ["/", "/index.html", "/app.js", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await cache.addAll(SHELL_URLS);
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (![SHELL, DATA].includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.pathname.startsWith("/api/")) return;   // network only
  if (url.pathname.startsWith("/data/") || url.hostname.endsWith("open-meteo.com")) {
    event.respondWith(networkFirst(event.request));
  } else {
    event.respondWith(caches.match(event.request).then((hit) => hit ?? fetch(event.request)));   // cache first
  }
});

async function networkFirst(request) {
  const cache = await caches.open(DATA);
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put(request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(request);
    if (!hit) throw new Error("offline and not cached");
    const headers = new Headers(hit.headers);
    headers.set("x-from-cache", "1");                // lets the UI label stale data
    return new Response(await hit.blob(), { status: 200, headers });
  }
}
