// Runs before every test file (vitest setupFiles). The Netlify build runs `npm test`, and Netlify sets
// NETLIFY, CONTEXT, SITE_ID and similar variables in that process. netlify/lib/env.ts correctly refuses
// BEACHDAY_TEST_MODE whenever it sees them, so the function tests could not use their local mocks there.
// Tests must not depend on where they run, so each test worker starts without the Netlify markers.
// It also drops the real API keys and Supabase settings, so no test can ever reach a real service or
// print a real secret. This only changes the test worker's own process.env; the build and the deployed
// functions are unaffected, and the guard itself is still tested in tests/unit/security.test.ts.
const NETLIFY_MARKERS = [
  "NETLIFY", "SITE_ID", "DEPLOY_ID", "AWS_LAMBDA_FUNCTION_NAME", "NETLIFY_BLOBS_CONTEXT", "NETLIFY_DEV",
  "LAMBDA_TASK_ROOT", "AWS_EXECUTION_ENV", "NETLIFY_BUILD_BASE", "CONTEXT",
];
const REAL_SETTINGS = [
  "ANTHROPIC_API_KEY", "GITHUB_TOKEN", "SUPABASE_URL", "SUPABASE_ANON_KEY",
  "ANTHROPIC_BASE_URL", "GITHUB_API_URL", "GITHUB_REPO", "GITHUB_BRANCH",
];
for (const name of [...NETLIFY_MARKERS, ...REAL_SETTINGS]) delete process.env[name];
