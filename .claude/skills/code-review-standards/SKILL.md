---
name: code-review-standards
description: "How Beach Day changes are reviewed: what to check, severity levels and the review report format. Use when reviewing a diff, a pull request or an Agent Console proposal."
user-invocable: false
---

# Code review

Review the diff, not the author. For each finding give: file:line, what is wrong, a concrete failure scenario, and a fix.

Severity:
- **Blocker:** wrong result, security hole, secret exposure, broken build, violates `docs/decisions.md`.
- **Major:** missing tests for new logic, accessibility failure, contract change without types.
- **Minor:** naming, duplication, unclear code.

Always check:
1. Correctness: edge cases (missing marine data, DST days, empty arrays, network failure).
2. Tests: new logic has unit tests; bug fixes have a regression test.
3. Fit: module boundaries in the `architecture-decisions` skill; no new servers or hosts.
4. Security: no secrets in client code; inputs validated server-side; allow-list respected.
5. Accessibility: text alternatives, not colour alone, focus, labels.
6. Scope: the change does only what was asked.

Report format: `Verdict: approve | changes needed`, findings by severity, then `## Handoffs` (e.g. security issues to `security-engineer`).
