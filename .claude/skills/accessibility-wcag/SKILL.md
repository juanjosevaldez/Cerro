---
name: accessibility-wcag
description: "WCAG 2.2 AA requirements and testing for Beach Day: colour, contrast, reflow, target size, focus, keyboard, live regions for streaming, charts and screen readers. Use when designing, building or testing any UI."
user-invocable: false
---

# Accessibility (WCAG 2.2 AA)

Checklist with rationale: `docs/05-testing-and-accessibility.md` §5.3.

- **1.4.1** Verdict = text + icon + colour. Diffs use `+`/`−` markers, not only red/green.
- **1.4.3 / 1.4.11** Contrast 4.5:1 for text, 3:1 for UI elements and focus rings, checked on glass over the worst background.
- **1.4.10** Reflow at 320 CSS px with no page-level horizontal scroll.
- **1.4.12** Text spacing overrides don't clip content.
- **1.4.13** Tooltips can be dismissed (Esc), hovered and stay visible.
- **2.1.1** Everything works by keyboard: picker, tabs, chat, Approve/Reject.
- **2.4.7 / 2.4.11** Focus is visible and never hidden under sticky bars.
- **2.5.8** Targets ≥ 24×24 CSS px (aim for 44).
- **1.1.1 / 1.3.1** Icons have text alternatives. Hourly data is a real `<table>`. Charts have a table alternative.
- **3.3.1–3.3.3** Labelled inputs, with errors in text and a suggestion.
- **4.1.2** Prefer native controls; custom widgets follow ARIA patterns.
- **4.1.3** Status messages (updated, offline, job progress, committed) use `role="status"`. Stream announcements are throttled (per sentence or at the end).
- Honour reduced motion, reduced transparency, dark mode and 200% zoom.
- Test: axe in every Playwright page, plus manual VoiceOver (iOS) and TalkBack (Android) each release.
