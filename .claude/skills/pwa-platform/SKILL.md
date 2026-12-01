---
name: pwa-platform
description: "Progressive Web App requirements for Beach Day on iPhone and Android: manifest, icons, service worker caching, install prompts, update flow, Web Push limits and the Capacitor boundary. Use when touching the manifest, service worker, install UX or offline behaviour."
user-invocable: false
---

# PWA platform

Reference: `docs/02-pwa-installability.md` (MDN and WebKit sources).

## Installability
- Served over HTTPS (Netlify).
- Every page has `<link rel="manifest" href="/manifest.webmanifest">`, served as `application/manifest+json`.
- Manifest has `name`/`short_name`, `icons` with 192 and 512 px (plus a maskable 512), `start_url`, `display: standalone`, `id`, `scope`, `theme_color` and `background_color`. Never set `prefer_related_applications: true`.
- Add `<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">`; it overrides manifest icons on iOS.

## Android
- Capture `beforeinstallprompt`, show your own Install button, and call `prompt()` on tap.
- Chrome installs a WebAPK. `description` and `screenshots` show in the Android install sheet.

## iOS
- There is no install prompt and no `beforeinstallprompt`.
- Show a one-time dismissible hint ("Share → Add to Home Screen") when on iOS and not standalone.
- Web Push works only for Home Screen apps (iOS 16.4+), and permission must follow a user tap.
- Use `viewport-fit=cover` with `env(safe-area-inset-*)`.

## Service worker
- Precache the app shell with a versioned cache name; delete old caches on `activate`.
- Open-Meteo: network-first with cache fallback (max age ~30 min); label stale data.
- `/api/*` and `/console`: network-only, never cached.
- New version waiting → show an "Update available" toast; don't swap mid-session.
- `sw.js` is served with `Cache-Control: no-cache`.

## Native boundary
Stay a PWA. Capacitor only for App Store listing, widgets or reliable background alerts (project lead decision).
