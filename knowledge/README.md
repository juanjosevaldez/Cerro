# Agent knowledge

Each agent in `.claude/agents/` has a folder here with its own reference material.

- **`docs/`** holds reference notes taken from official documentation. Each note cites its source link and the date it was read.
- **`examples/`** holds two or three small worked examples that show what good looks like. Every runnable example has been run.

Every agent's file has a **Before you answer** section. It tells the agent to read its whole folder first and to prefer it over memory.

| Agent | Main sources | Examples |
|---|---|---|
| [`orchestrator`](orchestrator/) | Claude Code docs: subagents, skills | Plan validator (run), delegation brief, handoff routing |
| [`agent-builder`](agent-builder/) | Claude Code docs: subagent and skill formats | New agent and skill checked with `claude plugin validate` (run), eval file, improvement loop |
| [`software-architect`](software-architect/) | adr.github.io; Netlify, Vite, Open-Meteo, Claude and GitHub limits | ADR, contract guard (run), boundary check (run) |
| [`open-meteo-integration`](open-meteo-integration/) | open-meteo.com: forecast, marine and terms pages | URL builder, parser for **real recorded responses**, cache and retry wrapper (all run) |
| [`pwa-mobile-engineer`](pwa-mobile-engineer/) | MDN, web.dev, WebKit, Capacitor | Manifest check, real service worker offline test, install prompt on Android and iOS (all run in Chromium) |
| [`security-engineer`](security-engineer/) | OWASP cheat sheets, OWASP LLM01, GitHub fine-grained tokens, Vite | scrypt hashing, session cookie and CSRF, path allow-list (all run) |
| [`agent-console-engineer`](agent-console-engineer/) | Claude API docs (Messages, models, streaming, tool use, errors); GitHub REST (contents, trees, commits, refs) | SDK streaming, tool loop, atomic commit (all run against local mock servers) |
| [`ui-designer-apple-liquid-glass`](ui-designer-apple-liquid-glass/) (Sable) | Apple HIG: materials, color, typography, accessibility | Token contrast check (run), rendered glass tab bar (run), component spec |
| [`ux-designer-apple-hig`](ux-designer-apple-hig/) (Wren) | Apple HIG: tab bars, sheets, writing, accessibility; WCAG 2.2; web.dev | Copy linter (run), Today flow and states, approve flow |
| [`qa-engineer`](qa-engineer/) | Playwright docs: emulation, mocking, best practices, accessibility | Mobile e2e with mocked API, axe scan, unit tests (all run) |
| [`netlify-engineer`](netlify-engineer/) | Netlify docs: functions, background and streaming, environment variables, Blobs, headers, rate limits | `netlify.toml` check, function with its own headers, Blobs compare-and-set (all run) |
| [`frontend-engineer`](frontend-engineer/) | MDN (live regions, streams), WCAG 2.2, Vite | Streaming chat client, day cards checked at 320 px and 200% text (all run) |
| [`beach-conditions-analyst`](beach-conditions-analyst/) | NWS (heat, lightning, rip currents), EPA UV scale, Florida statute 380.276, Open-Meteo | Gates and ramps, real-day verdict, reasons and UV advice (all run) |

## Running the examples

```bash
cd knowledge
npm install
node run-examples.mjs                # everything
node run-examples.mjs qa-engineer    # one agent
```

- **Requirements:** Node 22 or later, which runs `.ts` files directly, and Playwright with Chromium.
- **Network:** no example calls a paid or live API. Claude and GitHub are replaced by local mock servers, and Open-Meteo by responses recorded on 2026-12-01.

**Last full run:** 2026-12-01. All **30/30** runnable examples passed.

## What running the examples taught us

Each of these came from an example that failed at first or from a recorded API response. They are now written into the notes:

- **Open-Meteo, water temperature:** the Marine API returns `sea_surface_temperature` in **°C** even with `length_unit=imperial`. Convert it yourself.
- **Open-Meteo, wind units:** wind speed units are written as `"mp/h"`.
- **Open-Meteo, several beaches:** when you ask for several beaches, every item after the first carries a `location_id`.
- **Open-Meteo, errors:** a bad request returns HTTP 400 with `{"error":true,"reason":...}`.
- **Claude SDK auth:** `@anthropic-ai/sdk` 1.16.0 sends the API key as `Authorization: Bearer`, not as `x-api-key`.
- **Netlify headers:** custom headers set in `netlify.toml` are **not** applied to function responses, so every function must set its own security headers.
- **scrypt:** hashing at OWASP's strength (N=2^17) fails on Node's default `maxmem`. You must raise `maxmem`.
- **axe accessibility scans:**
  - A `placeholder` counts as an accessible name, so a field with only a placeholder is not flagged.
  - A square that means something only through its colour is not detected at all.
- **Charset:** an HTML response with no charset turns `°` into `Â°`.
- **web.dev code sample:** the first precaching snippet on web.dev's caching page doesn't parse. Use the async version instead.
- **Scoring:** a calm, warm but overcast day scores "great" (92), because cloud cover has only a 10% weight. That weighting is flagged for the analyst to review.
