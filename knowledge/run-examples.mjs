// Runs every runnable worked example in knowledge/*/examples.
// A runnable example is a file named *.run.mjs or *.run.ts. Each one exits 0 on success.
// Usage: npm install && npm run examples   (optionally: node run-examples.mjs <agent-name>)
import { readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const only = process.argv[2];

function find(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) find(p, out);
    else if (/\.run\.(mjs|ts)$/.test(name) && p.includes(`${"/examples/"}`)) out.push(p);
  }
  return out;
}

const files = find(root).filter((f) => !only || relative(root, f).startsWith(only + "/")).sort();
let failed = 0;
for (const file of files) {
  const started = Date.now();
  const r = spawnSync(process.execPath, [file], { cwd: dirname(file), encoding: "utf8", timeout: 180_000 });
  const ok = r.status === 0;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${relative(root, file)}  (${Date.now() - started} ms)`);
  if (!ok) console.log((r.stdout || "") + (r.stderr || "") + (r.error ? String(r.error) : ""));
}
console.log(`\n${files.length - failed}/${files.length} examples passed`);
process.exit(failed ? 1 : 0);
