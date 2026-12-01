---
name: agent-evaluation
description: "How to test and improve the Beach Day agents: test tasks, grading, regressions and prompt changes. Use when an agent underperforms, before changing an agent's prompt, model or skills, or when reviewing agent quality after a project phase."
user-invocable: false
---

# Agent evaluation and improvement

1. **Collect evidence.** Record the task, the agent's output, and what was wrong: wrong lane, missed decision, factual error, missing handoff, too long, or unsafe action.
2. **Write test tasks.** Keep 3–5 short, realistic tasks per agent in `docs/agent-evals/<agent-id>.md`. Each task has pass criteria that can be checked (file created, decision respected, handoff present, correct numbers from the docs).
3. **Change one thing at a time:** the prompt, a skill, the tool list, or the model. Prefer fixing a shared skill when several agents fail the same way.
4. **Re-run the tasks** before and after. Keep the change only if it passes more tasks without breaking others.
5. **Log** each change in the eval file (date, change, result).

Signals to fix:
- Agent edits files outside its lane → tighten the body's "Rules" and `tools`.
- Agent ignores a decision → reference `docs/decisions.md` explicitly in the skill it uses.
- Report missing `## Handoffs` → restate the report format at the end of the body.
- Cost too high → try `sonnet`, or trim preloaded skills.

Never weaken a security rule to make a test pass; ask `security-engineer`.
