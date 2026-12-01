# Claude Code: skills, as they affect orchestration

Source: https://code.claude.com/docs/en/skills (read 2026-12-01) and https://code.claude.com/docs/en/sub-agents#preload-skills-into-subagents

- An agent's `skills:` list injects "the full content of each listed skill … into the subagent's context at startup, up to the first 32 distinct names". Experts therefore already know their skills; don't paste skill text into briefs.
- Subagents "can still discover and invoke project, user, and plugin skills through the Skill tool" unless `Skill` is removed from their tools.
- A skill with `disable-model-invocation: true` cannot be preloaded.
- Project skills live in `.claude/skills/<name>/SKILL.md`; Claude Code watches the folder, so edits apply without a restart.
- Skill text "stays in context across turns" once loaded, so keep briefs short and point to files instead of restating long rules.
