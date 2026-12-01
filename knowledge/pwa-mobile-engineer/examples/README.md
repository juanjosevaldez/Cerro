# Examples for `pwa-mobile-engineer`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs pwa-mobile-engineer`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-manifest-installability.run.mjs` | Manifest vs MDN's Chromium criteria; icons are real 192/512 PNGs; correct content type. |
| `02-offline-service-worker.run.mjs` | Real service worker in Chromium: caches shell and data, offline reload works and is labelled, `/api/*` never cached. |
| `03-install-prompt-per-platform.run.mjs` | Android: `beforeinstallprompt` → own Install button. iPhone: Share → Add to Home Screen hint. |
| `app/` | The tiny PWA used by the examples (index.html, app.js, sw.js, manifest, icons). |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs pwa-mobile-engineer`).
