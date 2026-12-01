# Web app manifest and installability

Sources (read 2026-12-01):
- MDN, Making PWAs installable: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- MDN, Web application manifest: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest

## Requirements
- Secure context: "For a PWA to be installable it must be served using the `https` protocol, or from a local development environment using `localhost` or `127.0.0.1`."
- Manifest linked from every page: `<link rel="manifest" href="manifest.json" />` ("If an app has multiple pages, every page must reference the manifest").
- Chromium (Chrome, Samsung Internet, Edge) require:
  - `name` or `short_name`
  - `icons` with a **192px** and a **512px** icon
  - `start_url`
  - `display` and/or `display_override`
  - `prefer_related_applications` false or absent
- A service worker is not strictly required for installability by MDN's account, but we ship one for offline use.
- Browser support: Chromium installs on all desktop OSes; Safari 17+ (macOS Sonoma) offers File → Add to Dock "for any web app with or without a manifest file"; "Firefox does not support installing PWAs using a manifest file."

## Manifest file
- File types: `.webmanifest` with `Content-Type: application/manifest+json`, or `.json` with `application/json`.
- Members: `name`, `short_name`, `description`, `icons`, `start_url`, `scope`, `id`, `display`, `display_override`, `theme_color`, `background_color`, `orientation`, `categories`, `screenshots`, `shortcuts`, `prefer_related_applications`, `related_applications`, `share_target`, `launch_handler`, `file_handlers`, `protocol_handlers`, `scope_extensions`, `note_taking`, `serviceworker`.
- MDN example:
```json
{ "short_name": "MDN", "name": "MDN Web Docs",
  "icons": [{ "src": "/favicon-192x192.png", "sizes": "192x192", "type": "image/png" },
            { "src": "/favicon-512x512.png", "sizes": "512x512", "type": "image/png" }],
  "start_url": ".", "display": "standalone", "theme_color": "black", "background_color": "white" }
```
- Android only: `description` and `screenshots` appear in the install dialog.
