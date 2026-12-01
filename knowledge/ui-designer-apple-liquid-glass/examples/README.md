# Examples for `ui-designer-apple-liquid-glass`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs ui-designer-apple-liquid-glass`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-token-contrast.run.mjs` | Every token pair meets WCAG AA in light and dark, including text on glass over the worst background. |
| `02-glass-tab-bar-render.run.mjs` | Renders the glass tab bar on an iPhone viewport: labels, 44 px targets, glass only on navigation, reduced motion, axe-clean. |
| `03-verdict-badge-spec.md` | A complete component spec hand-off. |
| `tokens.css` | Example tokens. |
| `screenshots/` | Reference renders (light, dark). |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs ui-designer-apple-liquid-glass`).
