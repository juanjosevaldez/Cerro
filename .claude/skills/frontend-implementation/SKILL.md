---
name: frontend-implementation
description: "How Beach Day screens are built: components, state, data flow, the beach picker, day cards, hourly view, console chat and diff viewer. Use when implementing or changing UI code."
user-invocable: false
---

# Front-end implementation

- Framework: Vite plus a light framework (choice recorded in an ADR). Components live in `src/ui/`.
- Data flow: `src/api` fetches → `src/scoring` (pure) → UI renders `DayResult[]`. UI never recomputes scores.
- Screens:
  - **Today**: verdict, best window, reasons, UV advice.
  - **Week**: day cards.
  - **Day detail**: hourly table and chart.
  - **Compare beaches.**
  - **Settings**: units, profile.
  - **Console** (lazy-loaded): login, agent list, chat, proposal diff, approve or reject.
- Implement exactly the tokens and component specs from the designers. Don't invent colours or spacing; ask through a handoff.
- Every async view has loading, error, empty and offline states.
- Streaming chat:
  - Read SSE with `fetch` and a stream reader.
  - Render markdown through a sanitiser (DOMPurify). Never `innerHTML` raw text.
  - Announce completion through a polite live region, throttled.
- Diff viewer: unified diff with `+`/`−` markers and line numbers, not colour alone. Approve and Reject are clearly labelled buttons. Approve needs a confirm step.
- Keep the attribution footer ("Weather data by Open-Meteo.com", NWS link, "not a safety service") on every forecast screen.
- Every new component has a unit or e2e test and passes axe.
