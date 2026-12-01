# MDN: ARIA live regions

Source: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions (read 2026-12-01)

- `polite`: "Normally, only `aria-live="polite"` is used." Updates are spoken "whenever the user is idle."
- `assertive`: "should only be used for time-sensitive/critical notifications… it can be extremely annoying and disruptive and should only be used sparingly."
- `off` does not mean silent: changes are announced only when focus is inside the element.
- **"Establish the live region before updating its content."** "The most reliable way to ensure that live regions are registered is to include them in the initial markup." If created with JavaScript, defer the content update (e.g. `setTimeout()`).
- `role="status"` is implicitly polite: "To maximize compatibility, add a redundant `aria-live="polite"` when using this role." `role="alert"` is assertive.
- `aria-atomic` (default `false`) reads the whole region when part changes; `aria-relevant` default `additions text`.

## Beach Day use
- One `<p role="status" aria-live="polite">` in the initial HTML of each screen for "Forecast updated", "Offline", job progress, "Committed".
- Streaming chat: don't announce every token. Keep the visible transcript un-announced and put one summary into the status region when a reply finishes (or per sentence).
- `role="alert"` only for blocking errors (e.g. "Approve failed").
