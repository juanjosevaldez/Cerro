# Service worker and caching

Sources (read 2026-12-01):
- MDN, Offline and background operation: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation
- web.dev, Caching: https://web.dev/learn/pwa/caching

## Lifecycle (MDN)
- "When the service worker is installed, it can fetch the resources from the server for the pages it controls … and add them to a local cache."
- On every request "the browser fires an event called `fetch` in service worker's global scope", where the worker can intercept it.
- `Cache` instances "are accessible through the `WorkerGlobalScope.caches` property".

## Precache on install (web.dev, async form)
```js
const urlsToCache = ["/", "app.js", "styles.css", "logo.svg"];
self.addEventListener("install", (event) => {
  let cacheUrls = async () => {
    const cache = await caches.open("pwa-assets");
    return cache.addAll(urlsToCache);
  };
  event.waitUntil(cacheUrls());
});
```
(Note: the first, promise-chain variant on that web.dev page has a stray `;` inside `event.waitUntil(...)` and does not parse; use the async form above.)

## Strategies (MDN)
- **Cache first:** "check the cache first before the network, meaning that we are more likely to return a quick response without incurring a network cost, but are more likely to return a stale response."
- **Network first:** "try to fetch the resource from the server first, and fall back to the cache if the device is offline."

## Beach Day mapping
- App shell: precache, cache-first, versioned cache name, delete old caches in `activate`.
- Forecast data: network-first with cache fallback; mark stale in the UI.
- `/api/*`: never cached.
- `waitUntil()` "asks the browser not to stop the service worker until the promise has settled".
