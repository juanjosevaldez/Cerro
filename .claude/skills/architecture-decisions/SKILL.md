---
name: architecture-decisions
description: "The Beach Day system architecture and how to record and apply architecture decisions (ADRs). Use when designing modules or data contracts, choosing a library, adding an endpoint, or checking that a change fits the static-site-plus-Netlify-Functions design."
user-invocable: false
---

# Architecture and decision records

Fixed context: `docs/decisions.md` (D1–D7) and `docs/03-architecture.md`.

## The shape
- Static front end (Vite build in `dist/`) does the beach-day work in the browser: calls Open-Meteo directly and scores locally with pure functions.
- Netlify Functions (`netlify/functions/*.mts`, TypeScript) exist only for the Agent Console: Supabase-verified auth (D7), agent list, chat (bounded streaming), proposals, approve → GitHub. Background jobs are deferred (ADR 0003).
- State: Netlify Blobs stores `ratelimit`, `proposals`, `audit` only, strong consistency, compare-and-set (ADR 0004). No `sessions` (Supabase owns sign-in) and no `jobs` (ADR 0003).
- No other servers, databases or third-party backends (D1). Anything that needs one must go to the project lead.

## Module boundaries
- `src/scoring/` pure, framework-free, no I/O. Inputs are typed API responses; output is the `DayResult` contract in `docs/01-beach-day-scoring.md` §1.5.
- `src/api/` Open-Meteo client only. `src/ui/` components only.
- `netlify/lib/` shared server code (auth, rate limit, allow-list, github, anthropic). Functions stay thin.
- Browser code never imports from `netlify/`.

Accepted ADRs: 0001 vanilla TypeScript and Vite; 0002 Supabase auth for the console; 0003 bounded streaming chat, no background jobs; 0004 Blobs state layout.

## ADRs
Write `docs/adr/NNNN-title.md` for any choice that is hard to reverse (framework, storage layout, API contract, auth scheme). Sections: Context, Decision, Alternatives, Consequences, Status. Link it from `docs/decisions.md` if the project lead approved it.

## Review checklist
- Does it respect D1–D7? Does it add a server, a secret in the browser, or a new external host? (CSP `connect-src` must be updated deliberately.)
- Is the contract typed and tested? Is the function within 60 s (sync/stream)? Chat stops itself at about 50 s (ADR 0003).
