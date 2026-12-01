# OWASP LLM01:2025 Prompt Injection

Source: OWASP Gen AI Security Project, https://genai.owasp.org/llmrisk/llm01-prompt-injection/ (read 2026-12-01)

- Definition: "A Prompt Injection Vulnerability occurs when user prompts alter the LLM's behavior or output in unintended ways. These inputs can affect the model even if they are imperceptible to humans…"
- Direct injection: the user's own prompt alters behaviour.
- Indirect injection: "occur when an LLM accepts input from external sources, such as websites or files." → In the Agent Console, **repository files returned by `read_file` are an indirect-injection channel.**

Mitigations listed by OWASP, and how Beach Day applies each:
| # | OWASP mitigation | Beach Day control |
|---|---|---|
| 1 | Constrain model behavior | System prompt: read and propose only |
| 2 | Define and validate expected output formats | `strict: true` tool schemas, server-side validation |
| 3 | Implement input and output filtering | Size limits, path normalisation, markdown sanitising in the UI |
| 4 | Enforce privilege control and least privilege access | Three tools only; token limited to one repo with Contents and Metadata only; write deny-list |
| 5 | Require human approval for high-risk actions | Nothing reaches GitHub until the user clicks Approve |
| 6 | Segregate and identify external content | Wrap file contents in tool results; never put them in the system prompt |
| 7 | Conduct adversarial testing and attack simulations | Security tests with hostile file contents and traversal paths |
