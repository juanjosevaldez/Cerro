---
name: typescript-web-tooling
description: "TypeScript and tooling conventions for Beach Day: Vite, ES modules, strict types, linting and scripts. Use when writing or reviewing any TypeScript, configuring the build, or adding dependencies."
user-invocable: false
---

# TypeScript and web tooling

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`. No `any` without a comment saying why.
- ES modules everywhere. Functions are `.mts` in `netlify/functions/`.
- Vite for the front end. Netlify runs `npm run build`, which builds the agent manifest, runs the tests, then builds with Vite.
- Scripts: `dev`, `build`, `test`, `test:e2e`, `lint`, `typecheck`. CI and the Netlify build call these, never ad-hoc commands.
- Dependencies: prefer none. Each new runtime dependency needs a reason in the PR or commit message, a check of size and maintenance, and `software-architect` approval. Pin exact versions with a lockfile.
- Agents may not edit `package.json` or lockfiles through the Agent Console (deny-list); those changes go through a normal reviewed commit.
- Dates: always use the `America/New_York` zone for beach days. Never use the device's zone for grouping hours into days.
- Units: keep API units explicit in type names (`tempF`, `waveFt`, `windMph`).
- Format with the project formatter; no unrelated reformatting in a change.
