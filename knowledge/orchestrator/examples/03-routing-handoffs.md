# Example 3: routing handoffs between waves

Experts have no `Agent` tool, so they cannot call each other. They end with `## Handoffs`; the orchestrator turns each item into a task.

## Incoming report (frontend-engineer, T6)
```
## Summary
- Built Today screen and day card; all states implemented.
## Files
- src/ui/today.ts, src/ui/day-card.ts, tests/ui/day-card.test.ts
## Verification
- npm test -- ui: 14 passed. axe on Today: 0 violations.
## Risks / open questions
- "Fair" badge text on the fair colour is 4.3:1 in dark mode (below 4.5).
## Handoffs
- to: ui-designer-apple-liquid-glass — darken --verdict-fair-text or lighten --verdict-fair in dark mode — measured 4.3:1, screenshot attached
- to: ux-designer-apple-hig — copy for "no beaches match your search" missing — screen: beach picker sheet
```

## Orchestrator action (next wave, run in parallel: different files)
| New task | Owner | Files | Brief includes |
|---|---|---|---|
| T12 | ui-designer-apple-liquid-glass | `src/ui/tokens.css` | the 4.3:1 measurement, both colours, "must pass 01-token-contrast" |
| T13 | ux-designer-apple-hig | `docs/design/today.md` | the screen, the missing state, the copy rules |
| T14 (after T12, T13) | frontend-engineer | `src/ui/beach-picker.ts` | the new copy key and the token change |

The orchestrator never forwards a vague "see above": it copies the exact numbers, paths and constraints into each brief.
