# 5. Testing and accessibility

## 5.1 Test pyramid

| Layer | Tool (recommendation) | What it covers |
|---|---|---|
| Unit | **Vitest** | Scoring ramps, gates, day aggregation, best-window search, timezone/date bucketing, unit conversions, allow-list/path validation, model alias mapping, agent frontmatter parsing |
| Contract / fixture | Vitest + recorded JSON | Real Open-Meteo responses saved under `tests/fixtures/` (sunny day, thunderstorm afternoon, rough sea, missing marine data, DST change day). The scorer is tested against fixtures, never the live API |
| Function | Vitest calling the exported handler with a `new Request(...)`; `netlify dev` for manual runs | Auth (no cookie → 401, bad signature → 401, expired → 401), rate-limit counters, proposal validation, approve flow with a **mocked GitHub API** (e.g. `msw`) including the "head moved" and "file changed" cases, chat handler with a **mocked Anthropic client** |
| End-to-end | **Playwright** (`--trace off` by default) with mobile projects (`devices['iPhone 15']`, `devices['Pixel 7']`) | Pick a beach → see 7 days; offline reload shows cached forecast with "Updated …" label; install hint on iOS emulation; console login → chat (mocked) → proposal diff → approve (mocked) |
| Accessibility | **@axe-core/playwright** in every e2e page + manual screen-reader pass | WCAG 2.2 AA (§5.3) |
| Performance / PWA | Lighthouse CI on Deploy Previews | Performance, accessibility, best practices. Lighthouse's dedicated PWA category was removed in recent versions; check installability with Chrome DevTools → Application → Manifest and an e2e assertion that the manifest has the required members |
| Security | Unit tests + CI grep | Path traversal (`../`, `%2e%2e/`, `src/../netlify/x`), deny-list wins over allow-list, no secrets in `dist/`, CSP header present, cookies have `HttpOnly; Secure; SameSite=Strict` |

### Rules for tests involving paid or external APIs

- CI **never** calls the Claude API or GitHub write endpoints. Use mocks. A manual `npm run smoke:claude` script may call the real API with Haiku 5.5 and `max_tokens` small, run only by a human.
- Open-Meteo live calls only in a nightly "canary" job that checks the response shape still matches our types (catches API changes).

### Scoring test cases (must exist before UI work)

1. Clear, 84 °F, UV 9, waves 1 ft, wind 8 mph, SST 82 °F → `great`, reason includes UV advice.
2. Same but `weather_code` 95 at 14:00 → afternoon hours `no-go`; best window before 13:00; verdict reflects morning.
3. Waves 5 ft, period 5 s, onshore 20 mph → `poor` with "choppy" reason.
4. Marine data missing (day 9+) → `waveFtMax: null`, score uses re-normalised weights, confidence `low`.
5. Apparent temp 104 °F → `no-go` (heat gate).
6. DST transition day (second Sunday of March / first Sunday of November) → 23/25 hourly values handled.
7. Precipitation probability 60% only at 06:00 (outside window) → no penalty.

## 5.2 CI pipeline (GitHub Actions or Netlify build)

1. `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` (unit + function).
2. `npm run build` → secret grep on `dist/` → fail on match.
3. On Deploy Preview: Playwright e2e against the preview URL + axe + Lighthouse CI budgets (e.g. LCP < 2.5 s on mobile, JS < 150 KB gzip).

**Decided (D3):** agent-approved commits go straight to `main` with no CI gate before production. To compensate, run the unit and function tests in the Netlify build (`npm run build` fails if tests fail, so a broken commit never replaces the live deploy), keep the Approve-time validation strict, and keep rollback one click away.

## 5.3 Accessibility (WCAG 2.2 AA)

Target **WCAG 2.2 Level AA** ([quick reference](https://www.w3.org/WAI/WCAG22/quickref/)). Most relevant criteria for this app:

| SC | Level | What it means for Beach Day |
|---|---|---|
| 1.1.1 Non-text content | A | Weather icons have text alternatives ("Thunderstorms"); decorative waves `alt=""` |
| 1.3.1 Info and relationships | A | Day cards are a list; hourly table is a real `<table>` with headers; chart has a data-table alternative |
| **1.4.1 Use of colour** | A | Verdict is **text + icon + colour**, never colour alone (Great/Good/Fair/Poor/No-go) |
| 1.4.3 Contrast (minimum) | AA | Text ≥ 4.5:1 (check light and dark themes, and text on sunny/sand backgrounds) |
| 1.4.10 Reflow | AA | Works at 320 CSS px wide without horizontal scrolling (hourly strip may scroll horizontally as a component, but page must not) |
| 1.4.11 Non-text contrast | AA | Chart lines, focus rings, score rings ≥ 3:1 |
| 1.4.12 Text spacing | AA | No clipping when users increase line/letter spacing; use relative units |
| 1.4.13 Content on hover/focus | AA | Chart tooltips dismissible (Esc), hoverable, persistent |
| 2.1.1 Keyboard | A | Beach picker, day tabs, chat, Approve/Reject all keyboard operable |
| 2.4.7 Focus visible / 2.4.11 Focus not obscured | AA | Visible focus ring; sticky header or chat input bar must not cover the focused element |
| **2.5.8 Target size (minimum)** | AA | Touch targets ≥ 24×24 CSS px (aim for 44×44 on mobile) |
| 3.3.1 / 3.3.2 / 3.3.3 | A/AA | Login and chat inputs have labels; errors described in text ("Wrong password, 3 tries left") |
| 4.1.2 Name, role, value | A | Custom beach picker exposes role/state (prefer native `<select>` or a combobox pattern) |
| **4.1.3 Status messages** | AA | Streaming chat output, "Forecast updated", "Offline", job progress and "Committed ✓" announced via `role="status"` / `aria-live="polite"` without stealing focus. Throttle live-region updates for streamed tokens (announce per sentence or on completion) |

Additional:

- Respect `prefers-reduced-motion` (no animated waves), `prefers-color-scheme`, and dynamic type / browser zoom up to 200%.
- Units: let users switch °F/°C and ft/m; always include units in text ("82 °F").
- Times in local beach time with explicit labels ("2 pm").
- Manual checks each release: VoiceOver on iOS Safari (installed PWA), TalkBack on Android Chrome, keyboard-only on desktop.
- The diff view in the console needs line-by-line text markers (`+`/`−`), not only red/green.

## Sources

- WCAG 2.2 Quick Reference — https://www.w3.org/WAI/WCAG22/quickref/
- MDN PWA installability (for manifest assertions) — https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- Netlify functions configuration (limits used in e2e timing tests) — https://docs.netlify.com/build/functions/configuration
