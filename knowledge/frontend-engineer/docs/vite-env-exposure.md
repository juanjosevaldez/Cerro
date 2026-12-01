# Vite: which environment variables reach the browser

Source: Vite, "Env Variables and Modes", https://vite.dev/guide/env-and-mode (read 2026-12-01)

- "Variables prefixed with `VITE_` will be exposed in client-side source code after Vite bundling."
- "`VITE_*` variables should _not_ contain sensitive information such as API keys. The values of these variables are bundled into your source code at build time. For production deployments, consider a backend server or serverless/edge functions to properly secure secrets."
- `.env.local` and `.env.[mode].local` are "local-only and can contain sensitive variables. You should add `*.local` to your `.gitignore`."

## Beach Day rule
No secret ever has a `VITE_` prefix (or any custom `envPrefix`). The post-build scan fails the build if `dist/` contains `sk-ant-`, `github_pat_` or any secret value.
