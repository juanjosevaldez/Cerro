# Example 3: improving an agent, one change at a time

**Symptom (from the orchestrator):** `frontend-engineer` twice used `innerHTML` to render chat output.

1. **Evidence.** Two reports, both rendering model output. The `frontend-implementation` skill says "never `innerHTML` raw text", but the agent's knowledge folder had no worked example of safe rendering.
2. **Hypothesis.** A concrete example beats a rule.
3. **Single change.** Add `knowledge/frontend-engineer/examples/01-streaming-chat-client.run.mjs` (renders with `textContent`, asserts `<img onerror>` is not rendered). No prompt edit.
4. **Re-test.** Eval task "render a streamed reply containing `<img src=x onerror=alert(1)>`" → passes 3/3 runs.
5. **Log it** in `docs/agent-evals/frontend-engineer.md`.
6. **Escalate when needed.** If it failed again, the next single change would be a line under "Working rules" in the agent file, reviewed by `security-engineer` (security-relevant).
