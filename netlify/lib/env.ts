// Runtime configuration and the test-mode guard (Vera, security-engineer + Dex, netlify-engineer).
//
// BEACHDAY_TEST_MODE=1 exists only for local runs and automated tests. It does NOT bypass auth: tokens are
// still verified against a JWKS. It only allows http:// upstream URLs (local mocks for Supabase, Claude and
// GitHub) and an in-memory store instead of Netlify Blobs. It is refused whenever the process looks like a
// Netlify build or a deployed function, and the build (scripts/postbuild.mjs) fails if it is set on Netlify.

type Env = Record<string, string | undefined>;

export function runningOnNetlify(env: Env = process.env): boolean {
  return env.NETLIFY === "true" || !!env.SITE_ID || !!env.DEPLOY_ID || !!env.AWS_LAMBDA_FUNCTION_NAME ||
    !!env.NETLIFY_BLOBS_CONTEXT || !!env.NETLIFY_DEV || env.CONTEXT === "production" ||
    env.CONTEXT === "deploy-preview" || env.CONTEXT === "branch-deploy";
}

export function isTestMode(env: Env = process.env): boolean {
  if (env.BEACHDAY_TEST_MODE !== "1") return false;
  if (runningOnNetlify(env)) {
    console.error("BEACHDAY_TEST_MODE is set in a Netlify environment; ignoring it.");
    return false;
  }
  return true;
}

function httpsOnly(name: string, value: string | undefined, fallback?: string): string {
  const v = (value ?? fallback ?? "").replace(/\/+$/, "");
  if (!v) throw new ConfigError(`${name} is not set`);
  const u = new URL(v);
  if (u.protocol !== "https:" && !isTestMode()) throw new ConfigError(`${name} must use https`);
  return v;
}

export class ConfigError extends Error {}

export const config = {
  supabaseUrl: () => httpsOnly("SUPABASE_URL", process.env.SUPABASE_URL),
  supabaseAnonKey: () => {
    const k = process.env.SUPABASE_ANON_KEY;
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
