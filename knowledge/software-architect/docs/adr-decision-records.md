# Architecture decision records (ADRs)

Source: https://adr.github.io/ (read 2026-12-01)

- "An Architectural Decision (AD) is a justified design choice that addresses a functional or non-functional requirement that is architecturally significant."
- "An Architecturally Significant Requirement (ASR) is a requirement that has a measurable effect on the architecture and quality of a software and/or hardware system."
- "An Architectural Decision Record (ADR) captures a single AD and its rationale"; it helps "understand the reasons for a chosen architectural decision, along with its trade-offs and consequences."
- "The collection of ADRs created and maintained in a project constitute its decision log."
- Michael Nygard's template sections: **Title, Status, Context, Decision, Consequences**.

## Beach Day convention
- `docs/adr/NNNN-short-title.md` using Nygard's sections plus **Alternatives considered**.
- Status: Proposed → Accepted (project lead approval) → Superseded by NNNN.
- `docs/decisions.md` (D1–D6) is the project lead's decision log; ADRs record the technical decisions under it and link to the D-number they serve.
- See `../examples/01-adr-0001-score-in-browser.md`.
