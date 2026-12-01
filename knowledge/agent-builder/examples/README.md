# Examples for `agent-builder`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs agent-builder`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-validate-new-agent.run.mjs` | New agent + skill pass `claude plugin validate` and project conventions; unknown-field check. |
| `02-agent-eval-file.md` | Eval tasks with checkable pass criteria. |
| `03-improve-an-agent.md` | One-change-at-a-time improvement loop. |
| `sample/` | The sample agent and skill (deliberately not under `.claude/`). |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs agent-builder`).
