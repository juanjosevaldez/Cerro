# How descriptions, skills and CLAUDE.md reach an agent

Sources: https://code.claude.com/docs/en/sub-agents, https://code.claude.com/docs/en/skills (read 2026-12-01)

- Delegation: "Claude automatically delegates tasks based on the task description in your request, the `description` field in subagent configurations, and current context." Use "use proactively" in a description to encourage it.
- At startup a subagent receives: its system prompt (body), the task message, CLAUDE.md files, a git status snapshot, preloaded skills, and (if it has `SendMessage`) a sibling roster. It does **not** see the parent's history.
- `skills` preloads full text of up to 32 skills; skills with `disable-model-invocation: true` can't be preloaded; missing skills are skipped with a debug-log warning.
- Skill vs subagent: skills run "in the main conversation context"; subagents isolate verbose work and enforce tool restrictions.
- Evaluating skills: the skills page recommends iterating with evals (`skill-creator`; `claude plugin eval` for plugins). For our agents, see `agent-evaluation` skill and `docs/agent-evals/`.
