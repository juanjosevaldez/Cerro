// Runtime configuration and the test-mode guard (Vera, security-engineer + Dex, netlify-engineer).
//
// BEACHDAY_TEST_MODE=1 exists only for local runs and automated tests. It does NOT bypass auth: tokens are
// still verified against a JWKS. It only allows http:// upstream URLs (local mocks for Supabase, Claude and
// GitHub) and an in-memory store instead of Netlify Blobs. It is refused whenever the process looks like a
// Netlify build or a deployed function, and the build (scripts/postbuild.mjs) fails if it is set on Netlify.

type Env = Record<string, string | undefined>;

export function runningOnNetlify(env: Env = process.env): boolean {
  return env.NETLIFY === "true" || !!env.SITE_ID || !!env.DEPLOY_ID || !!env.AWS_LAMBDA_FUNCTION_NAME ||
    !!env.NETLIFY_BLOBS_CONTEXT || !!env.NETLIFY_DEV || !!env.LAMBDA_TASK_ROOT || !!env.AWS_EXECUTION_ENV ||
    !!env.NETLIFY_BUILD_BASE || env.CONTEXT === "production" || env.CONTEXT === "deploy-preview" ||
    env.CONTEXT === "branch-deploy" || env.CONTEXT === "dev";
}

export function isTestMode(env: Env = process.env): boolean {
  if (env.BEACHDAY_TEST_MODE !== "1") return false;
  if (runningOnNetlify(env)) {
    console.error("BEACHDAY_TEST_MODE is set in a Netlify environment; ignoring it.");
    return false;
  }
  return true;
}

/** An https origin only (no path, query, fragment or credentials), so the issuer string is exact. */
function httpsOrigin(name: string, value: string | undefined): string {
  const v = (value ?? "").trim().replace(/\/+$/, "");
  if (!v) throw new ConfigError(`${name} is not set`);
  let u: URL;
  try { u = new URL(v); } catch { throw new ConfigError(`${name} is not a URL`); }
  if (u.protocol !== "https:" && !(u.protocol === "http:" && isTestMode())) throw new ConfigError(`${name} must use https`);
  if (u.username || u.password || u.search || u.hash || u.pathname !== "/") throw new ConfigError(`${name} must be an origin only`);
  return u.origin;
}

export class ConfigError extends Error {}

export const config = {
  supabaseUrl: () => httpsOrigin("SUPABASE_URL", process.env.SUPABASE_URL?.trim()),
  supabaseAnonKey: () => {
    const k = process.env.SUPABASE_ANON_KEY?.trim();
    if (!k) throw new ConfigError("SUPABASE_ANON_KEY is not set");
    return k;
  },
  /** Upstream overrides are honoured only in test mode, so a stray env var can't redirect secrets. */
  anthropicBaseUrl: () => (isTestMode() && process.env.ANTHROPIC_BASE_URL) ? process.env.ANTHROPIC_BASE_URL : "https://api.anthropic.com",
  githubApiUrl: () => (isTestMode() && process.env.GITHUB_API_URL) ? process.env.GITHUB_API_URL.replace(/\/+$/, "") : "https://api.github.com",
  githubRepo: () => {
    const r = process.env.GITHUB_REPO ?? "juanjosevaldez/Cerro";
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r)) throw new ConfigError("GITHUB_REPO must be owner/name");
    return r;
  },
  githubBranch: () => {
    const b = process.env.GITHUB_BRANCH ?? "main";
    if (!/^[A-Za-z0-9._/-]+$/.test(b) || b.includes("..")) throw new ConfigError("GITHUB_BRANCH is invalid");
    return b;
  },
  dailyBudgetUsd: () => {
    const n = Number(process.env.AGENT_DAILY_BUDGET_USD ?? "5");
    return Number.isFinite(n) && n >= 0 ? n : 5;
  },
};
