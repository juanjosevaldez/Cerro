# 2. PWA installability (iPhone and Android) and when to go native

## 2.1 What a browser needs before it will install the app

From MDN, [Making PWAs installable](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable):

1. **Secure context.** *"For a PWA to be installable it must be served using the `https` protocol, or from a local development environment using `localhost` or `127.0.0.1`."* Netlify serves every site over HTTPS, so this is covered.
2. **A web app manifest linked from every page:** `<link rel="manifest" href="/manifest.webmanifest">`. Serve `.webmanifest` as `application/manifest+json` ([MDN manifest](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest)).
3. **Chromium (Chrome, Edge, Samsung Internet) requires these members:**
   - `name` or `short_name`
   - `icons` including a **192 px** and a **512 px** icon
   - `start_url`
   - `display` and/or `display_override`
   - `prefer_related_applications` absent or `false`
4. **Service worker:** MDN notes it is not strictly required for installability, but we ship one anyway for offline support and fast repeat loads (§2.4).

### Recommended manifest

```json
{
  "id": "/",
  "name": "Beach Day – South Florida",
  "short_name": "Beach Day",
  "description": "Is today a good beach day? Waves, wind, rain, UV and water temperature for South Florida beaches.",
  "start_url": "/?source=pwa",
  "scope": "/",
  "display": "standalone",
  "orientation": "portrait",
  "background_color": "#fdf6e3",
  "theme_color": "#0077b6",
  "categories": ["weather", "travel", "lifestyle"],
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "screenshots": [
    { "src": "/screens/today.png", "sizes": "1080x1920", "type": "image/png", "form_factor": "narrow", "label": "Today's verdict for South Beach" }
  ],
  "shortcuts": [
    { "name": "Today", "url": "/?view=today" },
    { "name": "Compare beaches", "url": "/?view=compare" }
  ]
}
```

`description` and `screenshots` are only shown in the install prompt **on Android** (MDN). Keep the Agent Console out of the manifest's `shortcuts`.

## 2.2 Android (Chrome)

- When criteria are met, Chrome fires **`beforeinstallprompt`**; the app can stash the event and call `prompt()` from its own "Install app" button (MDN). This event is **not** available on iOS.
- On devices with Google Mobile Services, Chrome installs the PWA as a **WebAPK**, so it gets a real entry in the launcher, app switcher and system settings (MDN).
- Optional later: list in Google Play via a Trusted Web Activity (TWA) without a full native rewrite (follow-up research if Play distribution is wanted).

## 2.3 iPhone / iPad (Safari and others)

- **No install prompt and no `beforeinstallprompt`.** Users install from the **Share → Add to Home Screen** menu. Since **iOS/iPadOS 16.4**, Chrome, Edge, Firefox and Orion on iOS can also add to Home Screen from their Share menu (MDN, [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
- The app should detect iOS + not standalone (`!matchMedia('(display-mode: standalone)').matches && !navigator.standalone`) and show a one-time, dismissible hint: "Tap Share, then Add to Home Screen".
- Add `<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">`. WebKit: *"If you do both, `apple-touch-icon` will take precedence over the Manifest-declared icons."*
- With a manifest whose `display` is `standalone` or `fullscreen`, the site *"becomes a Home Screen web app"* (WebKit). Add `<meta name="theme-color">` and use `viewport-fit=cover` + `env(safe-area-inset-*)` padding for the notch.
- **Web Push on iOS** works only for Home Screen web apps (iOS 16.4+), and permission must be requested *"in response to direct user interaction — such as tapping on a 'subscribe' button"* (WebKit). Badging API is also supported for Home Screen apps.
- iOS may evict storage of sites that are not used for a while; treat cached forecasts as disposable (they are).

## 2.4 Service worker plan

From MDN, [Offline and background operation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation):

| Request | Strategy | Why |
|---|---|---|
| App shell (HTML, CSS, JS, icons, `beaches.json`) | **Precache on `install`**, cache-first, versioned cache name | Instant load, works offline |
| Open-Meteo responses | **Network-first with cache fallback** (or stale-while-revalidate with a max age of ~30 min) | Fresh data when online; last forecast when offline, labelled "Updated 2 h ago" |
| `/api/agents/*` and console pages | **Network-only, never cached** | Authenticated, must not persist |

- Bump the cache version on every deploy and delete old caches in `activate`.
- Show an "Update available – reload" toast when a new service worker is waiting, instead of silently swapping mid-session.
- **Periodic Background Sync** (refresh forecasts while closed) is Chromium-only and *"it's up to the browser how often to generate periodic sync events"*. Treat it as a nice-to-have.
- **Push** ("Saturday looks great at Delray") needs a server to send pushes, VAPID keys and user permission; and *"all browsers require push events to be user visible"*. That is a v2 feature (scheduled Netlify Function + Blobs for subscriptions).

## 2.5 PWA vs native wrapper (Capacitor)

[Capacitor](https://capacitorjs.com/docs) is *"a cross-platform native runtime"* that packages a web app into native iOS/Android projects and exposes native APIs through a plugin API (Swift on iOS, Java on Android, JS on the web).

| Need | PWA is enough | Needs Capacitor (or native) |
|---|---|---|
| Install icon, offline, full-screen | ✅ | |
| Forecast, charts, geolocation for "nearest beach" | ✅ (Geolocation API) | |
| Push notifications on Android | ✅ | |
| Push notifications on iOS | ✅ only after Add to Home Screen, iOS 16.4+ | Native push if you need it **without** home-screen install, or richer notification features |
| Listing in the **App Store** / Play Store, store search, ratings | (Play via TWA possible) | ✅ App Store requires a native binary |
| Home-screen **widgets**, Apple Watch, Siri/Shortcuts, Live Activities | ❌ | ✅ |
| Reliable background refresh / geofencing ("alert when I'm near the beach") | ❌ (limited) | ✅ |
| In-app purchases | ❌ | ✅ (and Open-Meteo would then be commercial use) |

**Recommendation:** ship as a PWA. Keep the code framework-agnostic and free of browser-only assumptions in the scoring layer so a Capacitor wrapper can be added later if widgets, App Store presence or background alerts become requirements. Capacitor builds for iOS need macOS + Xcode and an Apple Developer account (general knowledge; verify in Capacitor's iOS docs before planning).

## Sources

- MDN, Making PWAs installable — https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- MDN, Web app manifest — https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest
- MDN, Offline and background operation — https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation
- WebKit, Web Push for Web Apps on iOS and iPadOS — https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Capacitor docs — https://capacitorjs.com/docs
