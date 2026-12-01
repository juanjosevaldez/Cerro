# Example 2: Today screen — flow, hierarchy and every state

All strings come from `copy-deck.json` (checked by `01-copy-lint.run.mjs`).

## Flow
1. Launch → last-used beach's **Today** tab (0 taps). First run: empty state with "Choose beach".
2. "Choose beach" opens a **medium-detent sheet** (HIG Sheets) with a search field, the list, and Cancel. Picking a beach closes the sheet.
3. Today → tap a day in **Week** → day detail (hourly table and chart, with a table alternative).

## Hierarchy (the answer first)
```
[Tab content]
  South Beach ▾                ← button opening the picker sheet (44 px target)
  ☀️ Great beach day           ← verdict: icon + text + colour (HIG Color, WCAG 1.4.1)
  Best 9 am–12 pm
  • Calm 1 ft waves  • 78 °F water  • Light wind
  UV 4 – protection needed…    ← EPA band wording
  ───
  Weather data by Open-Meteo.com · Rip current forecast (NWS)
  Not a safety service. Check lifeguard flags and the National Weather Service before swimming.
[Tab bar: Today · Week · Compare · Settings]   ← navigation only, always visible
```

## States
| State | What the user sees | Notes |
|---|---|---|
| Loading | Skeleton card + "Getting the latest forecast…" in a polite live region | no spinner-only screens |
| Success | as above | |
| Stale / offline | Last forecast + "You're offline. Showing the forecast from 9:40 am." | from the service worker cache |
| Error, no cache | "Can't reach the forecast right now. Try again in a minute." + **Try again** | error near the content, no blame |
| Empty | "Pick a beach to see today's forecast." + **Choose beach** | HIG: clear next step on blank screens |
| Storm day | "Not a beach day" + "Thunderstorms likely after 2 pm" | the reason is the first line, not hidden |
| Low confidence (day 5+) | "Forecast confidence: low (5+ days out)" under the verdict | honest uncertainty |

## Accessibility notes
- Order for VoiceOver: beach name → verdict → best window → reasons → UV → footer.
- Swipe between days also has Previous/Next buttons (HIG: alternatives to gestures).
- Text scales to 200% without clipping; card stacks vertically at 320 px.
