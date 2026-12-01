---
name: rate-limits-cost-control
description: "Rate limits, quotas and spend control for Beach Day: Netlify Free-plan rate-limit rules, Blobs counters, Claude token and dollar budgets, and Open-Meteo call limits. Use when adding an endpoint, changing models or effort, or investigating cost or 429s."
user-invocable: false
---

# Rate limits and cost control

## Netlify (Free plan, D4)
- Only **2** code-based rules per project; window ≤ 180 s; over-limit returns 429.
- Use them on `/api/agents/chat` (20/60 s) and `/api/proposals/:id/approve` (10/60 s), both aggregated by ip and domain (source: `netlify.toml`). Login is Supabase's job since D7, so there is no `/api/auth/login` rule.

## In code (Blobs counters)
- Per session: 200 chat requests/day and a token cap.
- Per day: the USD budget from `AGENT_DAILY_BUDGET_USD`.
- Jobs: none yet (background jobs deferred, ADR 0003).
- Proposals: ≤ 20/day.

## Claude cost
- Price table in code (per MTok input/output): `claude-opus-5-5` $4/$20, `claude-sonnet-5-5` $2/$10, `claude-haiku-5-5` $0.10/$0.50. Verify against the docs when changing models.
- Compute cost from `usage` after each call. Refuse new work with a clear message when the budget is hit.
- Levers in order:
  1. Prompt caching.
  2. Trim history.
  3. Lower effort.
  4. Cheaper model for chatty agents.
- Set `max_tokens` on every call.

## Open-Meteo
- Free non-commercial: < 600/min, 5,000/h, 10,000/day, 300,000/month.
- Batch beaches into one call per API and refresh ≤ every 30 min.
- If a forecast proxy is added, set CDN cache `s-maxage=1800`.

## Monitoring
- Watch the Netlify usage page (Free-plan allowance) and Anthropic Console usage weekly.
- 429 spikes go to `security-engineer` (abuse) or `netlify-engineer` (limits).
