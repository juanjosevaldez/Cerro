# WCAG 2.2 criteria the front end must implement

Source: https://www.w3.org/WAI/WCAG22/quickref/ (read 2026-12-01)

| SC | Level | Requirement (quick reference wording) | Implementation |
|---|---|---|---|
| 1.1.1 Non-text Content | A | text alternative for non-text content | decorative SVG `aria-hidden="true"`; meaningful icons have text next to them |
| 1.4.1 Use of Color | A | colour not the only visual means | verdict = text + icon + colour |
| 1.4.4 Resize Text | AA | text resizable up to 200 percent without loss of content (also HIG: "at least 200 percent") | `rem` units; test at 200% |
| 1.4.10 Reflow | AA | no loss of content "without requiring scrolling in two dimensions" | works at 320 CSS px; no page-level horizontal scroll |
| 1.4.12 Text Spacing | AA | no loss when spacing is increased | no fixed heights on text containers |
| 2.4.7 Focus Visible | AA | visible keyboard focus | `:focus-visible` outline 3 px |
| 2.5.8 Target Size (Minimum) | AA | targets ≥ 24×24 CSS px | 44 px for primary controls |
| 4.1.2 Name, Role, Value | A | name and role programmatically determinable | native elements first |
| 4.1.3 Status Messages | AA | status messages announced without focus | `role="status"` region |
