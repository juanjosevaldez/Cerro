---
name: ci-cd-release-gates
description: "Beach Day's build, CI and release gates: what runs in the Netlify build and on Deploy Previews, the secret scan, Lighthouse budgets and how Approve commits reach production. Use when changing the pipeline, investigating a failed deploy or signing off a release."
user-invocable: false
---

# CI/CD and release gates

## Netlify build (every deploy, including Approve commits to `main`)
1. `npm ci`
2. Agent manifest (`scripts/build-agents.mjs`): validate agents and skills.
3. `npm run lint`, `npm run typecheck`, then unit and function tests.
4. `vite build`.
5. Secret scan of `dist/`.

Any failure stops the deploy, and the previous deploy stays live.

## Deploy Previews (pull requests)
- Everything above, plus Playwright e2e and axe against the preview URL.
- Lighthouse budgets: mobile LCP < 2.5 s; first-view JS ≤ 150 KB gzip; no accessibility regressions.

## Approve commits (D3)
Go straight to production through the build gates above. No preview step.

## Release sign-off (feature milestones)
`qa-engineer` confirms tests pass and the manual VoiceOver and TalkBack checks are done; `security-engineer` signs off on console changes.

## Rollback
Publish the previous deploy in Netlify, then `git revert` on `main`.

Record pipeline changes in `docs/03-architecture.md`. Do not add steps that call paid APIs.
