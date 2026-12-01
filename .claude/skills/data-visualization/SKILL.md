---
name: data-visualization
description: "How Beach Day shows forecast data visually: day cards, hourly charts, score rings and comparisons, accessibly and legibly on phones. Use when designing or building charts or other data displays."
user-invocable: false
---

# Data visualisation

- Lead with the answer: the day card shows verdict, score, best window and the top reason. Charts are secondary detail.
- Hourly view: one shared time axis (local beach time, "9 am"…"5 pm").
  - Score as bars coloured by verdict token, each labelled with text.
  - Gated hours are hatched and labelled "Storm" or "Heat".
- Small multiples for rain probability, wind and gusts, waves and UV. No dual axes.
- Units on every axis and label. Round sensibly (waves 0.5 ft, temperatures 1 °F).
- Uncertainty: show the confidence label on days 3+. Don't draw precise lines for low-confidence days.
- Accessibility:
  - Every chart has a visible or toggleable data table and an `aria-label` summary ("Best 10 am–1 pm; storms after 2 pm").
  - Lines and marks ≥ 3:1 contrast. Not colour alone.
- Performance: draw with SVG or Canvas without a heavy chart library unless `software-architect` approves one. Lazy-load the detail charts.
- Compare view: one row per beach for the same day, sorted by score, with verdict text.
