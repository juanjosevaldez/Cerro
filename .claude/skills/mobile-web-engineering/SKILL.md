---
name: mobile-web-engineering
description: "Mobile web engineering for Beach Day on phones: viewport and safe areas, touch input, performance on mid-range devices, network and storage constraints. Use when building or reviewing anything that must feel fast and native on iPhone or Android."
user-invocable: false
---

# Mobile web engineering

- Viewport: `width=device-width, initial-scale=1, viewport-fit=cover`. Never disable zoom.
- Safe areas: pad fixed bars with `env(safe-area-inset-*)`. Test with the notch and the home indicator.
- Use `100dvh`, not `100vh`, for full-height layouts.
- Touch: targets ≥ 44×44 CSS px where possible (WCAG minimum is 24). Use `touch-action: manipulation` on buttons. Respond to tap in < 100 ms with visible feedback.
- Performance budget (mid-range Android, 4G): LCP < 2.5 s, INP < 200 ms, JS ≤ 150 KB gzip for the first view. Lazy-load the console and charts.
- Images: SVG icons; PNG only for app icons. Set width and height to avoid layout shift.
- Translucency and blur are expensive: limit `backdrop-filter` layers on screen (≤ 3), provide a solid fallback with `@supports`, and honour `prefers-reduced-transparency` where supported.
- Respect `prefers-reduced-motion` and `prefers-color-scheme`.
- Storage can be evicted on iOS; treat cached forecasts as disposable.
- Geolocation ("nearest beach") only after a user tap, with a manual picker as fallback.
