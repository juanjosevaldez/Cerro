// Write allow-list + deny-list for agent proposals (docs/04-agent-console.md §4.5), checked when a
// proposal is made and again at approval. Deny wins over allow. Based on knowledge/security-engineer/examples/03.
import { posix } from "node:path";

export const WRITE_ALLOW = [
  /^src\/(?!.*\.env).+\.(ts|tsx|js|jsx|css|html|json|svg)$/,
  /^public\/(?!sw\.js$).+\.(png|svg|webmanifest|json|txt)$/,
  /^docs\/(?!security).+\.md$/,
];
export const WRITE_DENY = [
  /^netlify\//, /^netlify\.toml$/, /^package(-lock)?\.json$/, /^pnpm-lock\.yaml$/,
  /^\.github\//, /^\.claude\//, /^scripts\//, /(^|\/)\.env/i, /(^|\/)\./,
  /(^|\/)_(headers|redirects)(\.|$)/i,            // Netlify routing/header files (would override the CSP)
  /(^|\/)sw\.(js|ts|mjs)$/i,                          // service worker: controls every page offline
  /^knowledge\//, /^netlify\b/i,
  // Scoring and tests need beach-conditions-analyst + qa-engineer review (CLAUDE.md), which one Approve click
  // can't give; and tests are the build gate for that same commit (D3). Change them through a pull request.
  /^src\/scoring\//i, /^tests\//i, /\.(test|spec)\.[cm]?[jt]sx?$/i, /(^|\/)__tests__\//i,
];
/** Reads are wider than writes but never secrets-bearing or generated paths. */
export const READ_DENY = [/(^|\/)\.env/i, /(^|\/)node_modules(\/|$)/, /^netlify\/lib\/_generated\//, /^dist(\/|$)/, /(^|\/)\.git(\/|$)/, /\.(pem|key|p12|pfx)$/i, /(^|\/)\.npmrc$/i];
/** Paths are plain ASCII names: no spaces, control characters, `%`, `\\`, quotes or Unicode look-alikes. */
const SAFE_CHARS = /^[A-Za-z0-9._@+\/-]+$/;

export type PathCheck = { ok: true } | { ok: false; why: string };

function basic(p: unknown): PathCheck {
  if (typeof p !== "string" || p.length === 0 || p.length > 200) return { ok: false, why: "length" };
  if (/[\0\\]/.test(p) || /%[0-9a-f]{2}/i.test(p) || !SAFE_CHARS.test(p)) return { ok: false, why: "forbidden characters or encoding" };
  if (p.startsWith("/") || p.split("/").includes("..")) return { ok: false, why: "absolute or traversal" };
  if (posix.normalize(p) !== p) return { ok: false, why: "not normalised" };
  return { ok: true };
}

export function checkWritePath(p: unknown): PathCheck {
  const b = basic(p); if (!b.ok) return b;
  const s = p as string;
  if (WRITE_DENY.some((r) => r.test(s))) return { ok: false, why: "denied" };
  if (!WRITE_ALLOW.some((r) => r.test(s))) return { ok: false, why: "not on allow-list" };
  return { ok: true };
}

export function checkReadPath(p: unknown): PathCheck {
  if (p === "") return { ok: true };            // repo root for list_files
  const b = basic(p); if (!b.ok) return b;
  if (READ_DENY.some((r) => r.test(p as string))) return { ok: false, why: "denied" };
  return { ok: true };
}

export const LIMITS = { maxFiles: 10, maxFileBytes: 100_000, maxTitle: 120, maxSummary: 2_000 };
