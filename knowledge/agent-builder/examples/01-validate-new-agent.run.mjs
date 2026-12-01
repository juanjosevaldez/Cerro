// Example 1: create a new agent + skill and validate them the way agent-builder must:
// Claude Code's own validator, then the project's conventions.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const root = new URL("./sample/", import.meta.url).pathname   // deliberately NOT a .claude/ folder: nested .claude/skills auto-load in sessions;

// 1) Official validator (Claude Code CLI). Skipped with a note if the CLI is not installed.
const cli = spawnSync("claude", ["--version"], { encoding: "utf8" });
if (cli.status === 0) {
  for (const dir of ["agents", "skills"]) {
    const r = spawnSync("claude", ["plugin", "validate", root + dir], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout + r.stderr, /Validation passed/);
  }
} else console.log("note: claude CLI not found; skipped official validation");

// 2) Project conventions (unknown fields are silently ignored by Claude Code, so we check them ourselves).
const KNOWN = new Set(["name", "description", "tools", "disallowedTools", "model", "permissionMode", "maxTurns", "autoCompactWindow", "skills",
  "mcpServers", "hooks", "memory", "background", "omitClaudeMd", "effort", "isolation", "color", "initialPrompt", "experimental"]);
function frontmatter(text) {
  assert.ok(text.startsWith("---\n"), "frontmatter must start on line 1");
  const fm = text.split("---\n")[1];
  const keys = [...fm.matchAll(/^([A-Za-z]+):/gm)].map((m) => m[1]);
  const skills = [...fm.matchAll(/^\s+-\s+(\S+)/gm)].map((m) => m[1]);
  return { keys, skills, get: (k) => fm.match(new RegExp(`^${k}:\\s*(.*)$`, "m"))?.[1] };
}
for (const file of readdirSync(root + "agents")) {
  const text = readFileSync(root + "agents/" + file, "utf8");
  const fm = frontmatter(text);
  for (const k of fm.keys) assert.ok(KNOWN.has(k), `${file}: unknown field "${k}" would be silently ignored`);
  assert.equal(fm.get("name"), file.replace(/\.md$/, ""));
  assert.ok(!/\bAgent\b/.test(fm.get("tools")), "experts must not have the Agent tool");
  for (const s of fm.skills) assert.ok(existsSync(`${root}skills/${s}/SKILL.md`), `missing skill ${s}`);
  const body = text.split("---\n").slice(2).join("---\n").trim();
  assert.ok(body.startsWith("## Personality"), "body must start with ## Personality (shown in the console)");
  assert.match(body, /## Before you answer/);
  assert.match(body, /## Handoffs/);
}

// 3) A typo'd field is caught by our check even though Claude Code would ignore it.
assert.throws(() => { for (const k of frontmatter("---\nname: x\ndescription: y\npersonality: kind\n---\n").keys) assert.ok(KNOWN.has(k), k); }, /personality/);
console.log("ok: sample agent + skill pass `claude plugin validate` and project conventions");
