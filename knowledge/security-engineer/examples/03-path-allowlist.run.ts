// Example 3: the Agent Console write allow-list with path normalisation and traversal tests.
// Self-contained mirror of netlify/lib/allowlist.ts (checked 2026-12-01). If that file changes, update this copy.
import assert from "node:assert/strict";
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

const allowed = ["src/ui/day-card.css", "src/api/open-meteo.ts", "public/icons/icon-192.png", "docs/design/day-card.md"];
const blocked: Record<string, string> = {
  // deny list
  "netlify/functions/agents-chat.mts": "denied",
  "netlify.toml": "denied",
  "package.json": "denied",
  ".github/workflows/ci.yml": "denied",
  ".claude/agents/orchestrator.md": "denied",
  "src/.env.production": "denied",
  "scripts/lint.mjs": "denied",
  "knowledge/README.md": "denied",
  "public/sw.js": "denied",
  "src/sw.ts": "denied",
  "public/_headers": "denied",
  "public/_redirects": "denied",
  "Netlify/x.ts": "denied",                      // case-insensitive
  "src/scoring/score.ts": "denied",              // needs analyst + QA review, not one click (D3)
  "tests/scoring/gates.test.ts": "denied",
  "src/ui/day-card.test.ts": "denied",
  "src/ui/day-card.spec.ts": "denied",
  "src/ui/__tests__/a.ts": "denied",
  // path checks
  "src/../netlify/functions/x.ts": "absolute or traversal",
  "../../etc/passwd": "absolute or traversal",
  "/src/a.ts": "absolute or traversal",
  "src//a.ts": "not normalised",
  "src/./a.ts": "not normalised",
  "src%2f..%2fnetlify/x.ts": "forbidden characters or encoding",
  "src\\..\\netlify\\x.ts": "forbidden characters or encoding",
  "src/a b.ts": "forbidden characters or encoding",       // ASCII character-set rule
  "src/caf\u00e9.ts": "forbidden characters or encoding",
  "src/\u0430.ts": "forbidden characters or encoding",    // Cyrillic look-alike
  // allow list
  "docs/security-threat-model.md": "not on allow-list",
  "README.md": "not on allow-list",
};
for (const p of allowed) assert.deepEqual(checkWritePath(p), { ok: true }, p);
for (const [p, why] of Object.entries(blocked)) assert.deepEqual(checkWritePath(p), { ok: false, why }, p);
assert.equal(checkWritePath(42).ok, false);
assert.equal(checkWritePath("src/" + "a".repeat(300) + ".ts").ok, false);
// Reads: wider than writes, but no secrets or generated paths.
assert.deepEqual(checkReadPath(""), { ok: true });
assert.deepEqual(checkReadPath("src/scoring/score.ts"), { ok: true });
for (const p of [".env", "src/.ENV.local", "node_modules/x/index.js", "dist/index.html", ".git/config", "key.pem"]) assert.equal(checkReadPath(p).ok, false, p);
console.log(`ok: ${allowed.length} allowed, ${Object.keys(blocked).length} hostile paths blocked`);
