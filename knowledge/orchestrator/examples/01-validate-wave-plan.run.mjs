// Example 1: validate an orchestrator plan before launching it: real agent ids, no two experts on the
// same file in one wave, dependencies only on earlier waves, and required reviews present.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const agentsDir = new URL("../../../.claude/agents/", import.meta.url);
const AGENTS = new Set(readdirSync(agentsDir).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)));

export function validate(plan) {
  const errors = [], waveOf = new Map();
  for (const w of plan.waves) for (const t of w.tasks) waveOf.set(t.id, w.wave);
  for (const w of plan.waves) {
    const owners = new Map();
    for (const t of w.tasks) {
      if (!AGENTS.has(t.owner) || t.owner === "orchestrator") errors.push(`${t.id}: unknown expert ${t.owner}`);
      for (const f of t.files) {
        const clash = [...owners.entries()].find(([g]) => g === f || g.endsWith("/") && f.startsWith(g) || f.endsWith("/") && g.startsWith(f));
        if (clash && clash[1] !== t.owner) errors.push(`wave ${w.wave}: ${t.id} and ${clash[1]} both touch ${f}`);
        owners.set(f, t.owner);
      }
      for (const dep of t.after ?? []) if (!(waveOf.get(dep) < w.wave)) errors.push(`${t.id}: depends on ${dep} which is not in an earlier wave`);
      const ui = t.files.some((f) => f.startsWith("src/ui/"));
      if (ui && t.owner === "frontend-engineer") for (const r of ["ux-designer-apple-hig", "ui-designer-apple-liquid-glass"])
        if (!(t.reviews ?? []).includes(r)) errors.push(`${t.id}: UI change needs review by ${r}`);
      if (t.files.some((f) => /^(netlify\/|netlify\.toml)/.test(f)) && !(t.reviews ?? []).includes("security-engineer")) errors.push(`${t.id}: needs security-engineer review`);
    }
  }
  return errors;
}

const plan = JSON.parse(readFileSync(new URL("./plan-today-screen.json", import.meta.url), "utf8"));
assert.deepEqual(validate(plan), []);
assert.equal(plan.waves[0].tasks.length, 5);                     // wave 1 runs 5 experts in parallel

// A broken plan is caught.
const bad = structuredClone(plan);
bad.waves[0].tasks.push({ id: "T10", owner: "frontend-engineer", files: ["src/ui/tokens.css"], summary: "tweak tokens", reviews: [] });
bad.waves[1].tasks[1].after = ["T9"];
bad.waves[1].tasks.push({ id: "T11", owner: "devops-guru", files: ["netlify.toml"], summary: "?" });
const errs = validate(bad);
assert.ok(errs.some((e) => e.includes("both touch src/ui/tokens.css")));
assert.ok(errs.some((e) => e.includes("T7: depends on T9")));
assert.ok(errs.some((e) => e.includes("unknown expert devops-guru")));
assert.ok(errs.some((e) => e.includes("T11: needs security-engineer review")));
assert.ok(errs.some((e) => e.includes("T10: UI change needs review")));
console.log("ok: plan valid (3 waves, 9 tasks); broken plan caught:\n  " + errs.join("\n  "));
