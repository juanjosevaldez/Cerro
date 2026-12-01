// Lightweight lint gates (no extra dependencies): rules the team must not break.
// - Browser code never imports server code (architecture-decisions skill).
// - No innerHTML / outerHTML / insertAdjacentHTML / document.write in browser code (XSS; agent output is untrusted).
// - No VITE_-prefixed secrets, no process.env in browser code.
// - Browser code only names the two Open-Meteo hosts (CSP connect-src); Supabase comes from env, GitHub is link-only.
// - Scoring stays pure: no fetch, storage, DOM or clock in src/scoring/.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const root = new URL("..", import.meta.url).pathname;
const errs = [];
const ALLOWED_HOSTS = new Set(["api.open-meteo.com", "marine-api.open-meteo.com"]);
const LINK_ONLY_HOSTS = new Set(["github.com"]); // commit links only, never fetched
function walk(d, out = []) { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; }
for (const f of walk(join(root, "src")).filter((p) => /\.(ts|js)$/.test(p))) {
  const rel = relative(root, f); const s = readFileSync(f, "utf8");
  if (/from\s+["'][./]*\/?netlify\//.test(s) || /from\s+["'](\.\.\/)+netlify\//.test(s)) errs.push(`${rel}: browser code imports netlify/`);
  if (/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write/.test(s)) errs.push(`${rel}: raw HTML insertion`);
  if (/process\.env|import\.meta\.env\.VITE_/.test(s)) errs.push(`${rel}: environment access in browser code`);
  for (const [, host] of s.replace(/^\s*\/\/.*$/gm, "").matchAll(/https:\/\/([a-z0-9.-]+)/gi)) {
    const h = host.toLowerCase();
    if (!ALLOWED_HOSTS.has(h) && !LINK_ONLY_HOSTS.has(h)) errs.push(`${rel}: external host ${h} not in CSP connect-src`);
  }
  if (rel.startsWith("src/scoring/") && /\b(fetch\(|localStorage|document\.|window\.|Date\.now|new Date)/.test(s)) errs.push(`${rel}: scoring must be pure`);
}
for (const f of walk(join(root, "netlify")).filter((p) => /\.(ts|mts)$/.test(p))) {
  const s = readFileSync(f, "utf8");
  if (/console\.(log|error|warn)\([^)]*process\.env/.test(s)) errs.push(`${relative(root, f)}: logs environment variables`);
}
if (errs.length) { console.error(errs.join("\n")); process.exit(1); }
console.log("lint: ok");
