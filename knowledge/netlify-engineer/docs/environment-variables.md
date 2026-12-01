# Environment variables and functions

Source: https://docs.netlify.com/build/functions/environment-variables (read 2026-12-01)

- Read with `process.env.VARIABLE_NAME` (the modern runtime also offers `Netlify.env.get("NAME")`).
- The variable must include the **Functions** scope (scope selection is available "on the Pro plan and above"; on Free all scopes apply — decision D4).
- "If using Lambda compatibility mode, the total size of all environment variables cannot exceed 4 KB."
- Secret values can be provided for functions (API keys, tokens). Mark them secret.
- **"Each deploy uses the environment variable values that were set at the time of deployment. To apply updated environment variable values, create a new deploy."**
- Only some read-only Netlify variables (`URL`, `SITE_NAME`, `SITE_ID`) are available at runtime; most read-only ones exist only during the build.

## Beach Day variables
- Secret: `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_BRANCH`. (`JOB_RUNNER_SECRET` is not needed until background jobs exist.)
- Not secret: `AGENT_DAILY_BUDGET_USD`.
- Public, fine in the browser (D7): `SUPABASE_URL`, `SUPABASE_ANON_KEY`. `scripts/postbuild.mjs` uses `SUPABASE_URL` to add the Supabase host to the CSP `connect-src` in `dist/_headers`. No service-role key is used.
- Retired by D7, remove from Netlify if set: `CONSOLE_PASSWORD_HASH`, `SESSION_SECRET`.
