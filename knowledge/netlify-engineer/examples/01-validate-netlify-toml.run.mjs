// Example 1: parse netlify.toml and check it against the project's rules (a cheap CI guard).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "smol-toml";

const cfg = parse(readFileSync(new URL("./netlify.toml", import.meta.url), "utf8"));
assert.equal(cfg.build.publish, "dist");
assert.equal(cfg.functions.directory, "netlify/functions");

const rule = (path) => cfg.headers.find((h) => h.for === path)?.values ?? {};
const csp = rule("/*")["Content-Security-Policy"];
const directives = Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
assert.deepEqual(directives["connect-src"], ["'self'", "https://api.open-meteo.com", "https://marine-api.open-meteo.com"]);
assert.ok(!csp.includes("api.anthropic.com") && !csp.includes("api.github.com"), "browser must never reach Claude/GitHub");
assert.ok(!csp.includes("'unsafe-inline'"));
assert.deepEqual(directives["frame-ancestors"], ["'none'"]);   // only works as a header, not <meta> (OWASP)
assert.equal(rule("/manifest.webmanifest")["Content-Type"], "application/manifest+json");
assert.equal(rule("/sw.js")["Cache-Control"], "no-cache");
// No secrets in config: environment variables belong in the Netlify UI, never in netlify.toml.
assert.ok(!/sk-ant-|github_pat_|ANTHROPIC_API_KEY\s*=/.test(readFileSync(new URL("./netlify.toml", import.meta.url), "utf8")));
console.log("ok: netlify.toml valid;", cfg.headers.length, "header rules");
