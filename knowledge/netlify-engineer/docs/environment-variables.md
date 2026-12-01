# Environment variables and functions

Source: https://docs.netlify.com/build/functions/environment-variables (read 2026-12-01)

- Read with `process.env.VARIABLE_NAME` (the modern runtime also offers `Netlify.env.get("NAME")`).
- The variable must include the **Functions** scope (scope selection is available "on the Pro plan and above"; on Free all scopes apply — decision D4).
- "If using Lambda compatibility mode, the total size of all environment variables cannot exceed 4 KB."
- Secret values can be provided for functions (API keys, tokens). Mark them secret.
- **"Each deploy uses the environment variable values that were set at the time of deployment. To apply updated environment variable values, create a new deploy."**
- Only some read-only Netlify variables (`URL`, `SITE_NAME`, `SITE_ID`) are available at runtime; most read-only ones exist only during the build.

## Beach Day variables
`ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_BRANCH`, `CONSOLE_PASSWORD_HASH`, `SESSION_SECRET`, `JOB_RUNNER_SECRET` (all secret), `AGENT_DAILY_BUDGET_USD` (not secret).
