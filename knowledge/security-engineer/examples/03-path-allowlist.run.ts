// Example 3: the Agent Console write allow-list with path normalisation and traversal tests.
import assert from "node:assert/strict";
import { posix } from "node:path";

const ALLOW = [
  /^src\/(?!.*\.env).+\.(ts|tsx|js|jsx|css|html|json|svg)$/,
  /^public\/(?!sw\.js$).+\.(png|svg|webmanifest|json|txt)$/,
  /^tests\/.+\.(ts|js|json)$/,
  /^docs\/(?!security).+\.md$/,
];
const DENY = [/^netlify\//, /^netlify\.toml$/, /^package(-lock)?\.json$/, /^pnpm-lock\.yaml$/, /^\.github\//, /^\.claude\//,
  /^scripts\//, /(^|\/)\.env/, /(^|\/)\./];

export function checkWritePath(p: unknown): { ok: true } | { ok: false; why: string } {
  if (typeof p !== "string" || p.length === 0 || p.length > 200) return { ok: false, why: "length" };
  if (/[\0\\]/.test(p) || /%[0-9a-f]{2}/i.test(p)) return { ok: false, why: "forbidden characters or encoding" };
  if (p.startsWith("/") || p.split("/").includes("..")) return { ok: false, why: "absolute or traversal" };
  if (posix.normalize(p) !== p) return { ok: false, why: "not normalised" };
  if (DENY.some((r) => r.test(p))) return { ok: false, why: "denied" };           // deny wins over allow
  if (!ALLOW.some((r) => r.test(p))) return { ok: false, why: "not on allow-list" };
  return { ok: true };
}

const allowed = ["src/scoring/score.ts", "src/ui/day-card.css", "public/icons/icon-192.png", "tests/scoring/gates.test.ts", "docs/design/day-card.md"];
const blocked: Record<string, string> = {
  "netlify/functions/agents-chat.mts": "denied",
  "netlify.toml": "denied",
  "package.json": "denied",
  ".github/workflows/ci.yml": "denied",
  ".claude/agents/orchestrator.md": "denied",
  "src/.env.production": "denied",
  "src/../netlify/functions/x.ts": "absolute or traversal",
  "../../etc/passwd": "absolute or traversal",
  "/src/a.ts": "absolute or traversal",
  "src//a.ts": "not normalised",
  "src/./a.ts": "not normalised",
  "src%2f..%2fnetlify/x.ts": "forbidden characters or encoding",
  "src\\..\\netlify\\x.ts": "forbidden characters or encoding",
  "public/sw.js": "not on allow-list",
  "docs/security-threat-model.md": "not on allow-list",
  "README.md": "not on allow-list",
};
for (const p of allowed) assert.deepEqual(checkWritePath(p), { ok: true }, p);
for (const [p, why] of Object.entries(blocked)) assert.deepEqual(checkWritePath(p), { ok: false, why }, p);
assert.equal(checkWritePath(42).ok, false);
assert.equal(checkWritePath("src/" + "a".repeat(300) + ".ts").ok, false);
console.log(`ok: ${allowed.length} allowed, ${Object.keys(blocked).length} hostile paths blocked`);
