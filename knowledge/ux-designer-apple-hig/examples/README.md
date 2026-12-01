# Examples for `ux-designer-apple-hig`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs ux-designer-apple-hig`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-copy-lint.run.mjs` | Lints the copy deck: forbidden phrases, sentence case, verb-first buttons, required footer, approve consequence. |
| `02-today-flow-and-states.md` | Today flow, hierarchy and every state with copy. |
| `03-approve-confirm-sheet.md` | Console review → confirm → commit flow and copy. |
| `copy-deck.json` | Example copy deck. |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs ux-designer-apple-hig`).
