// Example 3: a cheap architecture fitness check for CI — module boundaries, scorer purity,
// and no external hosts beyond the CSP allow-list. Run against sample-tree/ (2 good, 3 bad files).
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ALLOWED_HOSTS = new Set(["api.open-meteo.com", "marine-api.open-meteo.com"]);
function files(dir) { return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; }); }

export function check(root) {
  const problems = [];
  for (const f of files(join(root, "src"))) {
    const rel = relative(root, f), code = readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "");
    if (/from\s+["'][^"']*netlify\//.test(code)) problems.push(`${rel}: browser code imports server code`);
    if (rel.startsWith("src/scoring/") && /\b(fetch|Date\.now|new Date\(\)|document\.|window\.|localStorage)\b/.test(code)) problems.push(`${rel}: scorer is not pure`);
    for (const [, host] of code.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) if (!ALLOWED_HOSTS.has(host)) problems.push(`${rel}: external host ${host} not in CSP connect-src`);
    if (/process\.env|VITE_[A-Z_]*(KEY|TOKEN|SECRET)/.test(code)) problems.push(`${rel}: secret access in browser code`);
  }
  return problems.sort();
}

const problems = check(new URL("./sample-tree/", import.meta.url).pathname);
assert.deepEqual(problems, [
  "src/api/leak.ts: external host evil.example not in CSP connect-src",
  "src/scoring/bad-io.ts: scorer is not pure",
  "src/ui/bad-import.ts: browser code imports server code",
]);
console.log("ok: boundary check found exactly the 3 planted violations\n  " + problems.join("\n  "));
