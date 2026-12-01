// Build-time agent manifest (docs/04 §4.1). Reads .claude/agents/*.md, their preloaded skills and their
// knowledge folders, validates them, and writes (bundled into functions, never into dist/):
//   netlify/lib/_generated/agents.json          cards for the console list
//   netlify/lib/_generated/agents-prompts.json  name -> system prompt (agent body + skills + knowledge)
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { join, relative, extname } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
// Aliases from docs/04 §4.1. Unknown models fail the build (no silent fallback to another model).
const MODEL_MAP = { opus: "claude-opus-5-5", sonnet: "claude-sonnet-5-5", haiku: "claude-haiku-5-5", fable: "claude-fable-5-2" };
const KNOWN_IDS = new Set(Object.values(MODEL_MAP));
const LABEL = { "claude-opus-5-5": "Opus 5.5", "claude-sonnet-5-5": "Sonnet 5.5", "claude-haiku-5-5": "Haiku 5.5", "claude-fable-5-2": "Fable 5.2" };
const MAX_SKILLS = 32;
const KNOWLEDGE_EXT = new Set([".md", ".ts", ".mjs", ".js", ".json", ".css", ".html"]);
const KNOWLEDGE_BUDGET = 90_000;   // characters per agent

/** Minimal YAML frontmatter parser for our agent files: scalars, quoted strings and "- item" lists. */
export function parseFrontmatter(text) {
  if (!text.startsWith("---\n")) throw new Error("frontmatter must start on line 1");
  const end = text.indexOf("\n---", 4);
  if (end < 0) throw new Error("frontmatter is not closed");
  const data = {}; let listKey = null;
  for (const line of text.slice(4, end).split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && listKey) { data[listKey].push(unquote(item[1])); continue; }
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) throw new Error(`cannot parse frontmatter line: ${line}`);
    if (kv[2] === "") { data[kv[1]] = []; listKey = kv[1]; } else { data[kv[1]] = unquote(kv[2]); listKey = null; }
  }
  return { data, body: text.slice(end + 4).replace(/^\n+/, "") };
}
function unquote(s) {
  s = s.trim();
  if (s.startsWith('"') && s.endsWith('"')) return JSON.parse(s);
  if (s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  return s;
}

export function resolveModel(alias) {
  if (!alias || alias === "inherit") return MODEL_MAP.opus;
  if (MODEL_MAP[alias]) return MODEL_MAP[alias];
  if (KNOWN_IDS.has(alias)) return alias;
  throw new Error(`unknown model "${alias}" (allowed: ${Object.keys(MODEL_MAP).join(", ")} or a known id)`);
}

export function section(body, heading) {
  const m = new RegExp(`^## ${heading}\\s*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m").exec(body);
  return m ? m[1].trim() : "";
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (name === "node_modules" || name === "out" || name === "screenshots") continue;
    if (statSync(p).isDirectory()) walk(p, out); else if (KNOWLEDGE_EXT.has(extname(name))) out.push(p);
  }
  return out;
}

function knowledgeFor(root, name) {
  const dir = join(root, "knowledge", name);
  if (!existsSync(dir)) return { cards: [], text: "" };
  const files = walk(dir).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const cards = []; let text = ""; const skipped = [];
  for (const f of files) {
    const rel = relative(root, f);
    const content = readFileSync(f, "utf8");
    if (rel.includes("/docs/")) cards.push({ path: rel, title: (/^#\s+(.+)$/m.exec(content)?.[1] ?? rel).trim() });
    if (text.length + content.length > KNOWLEDGE_BUDGET) { skipped.push(rel); continue; }
    text += `\n\n### File: ${rel}\n\n${content.trim()}`;
  }
  if (skipped.length) text += `\n\n(Not included for length; read them with read_file: ${skipped.join(", ")})`;
  return { cards, text };
}
const rank = (p) => (p.endsWith("README.md") ? 0 : p.includes("/docs/") ? 1 : p.endsWith(".md") ? 2 : 3);

export function buildAgents({ root = ROOT } = {}) {
  const agentsDir = join(root, ".claude", "agents");
  const cards = []; const prompts = {}; const errors = []; const names = new Set();
  for (const file of readdirSync(agentsDir).filter((f) => f.endsWith(".md")).sort()) {
    try {
      const { data, body } = parseFrontmatter(readFileSync(join(agentsDir, file), "utf8"));
      if (typeof data.name !== "string" || !/^[a-z0-9-]+$/.test(data.name)) throw new Error("name must match ^[a-z0-9-]+$");
      if (`${data.name}.md` !== file) throw new Error("file name must equal name");
      if (names.has(data.name)) throw new Error("duplicate name");
      if (typeof data.description !== "string" || !data.description.trim()) throw new Error("description is required");
      names.add(data.name);
      const model = resolveModel(data.model);
      if (data.skills !== undefined && !Array.isArray(data.skills)) throw new Error("skills must be a YAML list");
      const skills = data.skills ?? [];
      if (skills.length > MAX_SKILLS) throw new Error(`at most ${MAX_SKILLS} skills can be preloaded`);
      const skillText = skills.map((s) => {
        if (!/^[a-z0-9-]+$/.test(s)) throw new Error(`skill name "${s}" is invalid`);
        const p = join(root, ".claude", "skills", s, "SKILL.md");
        if (!existsSync(p)) throw new Error(`skill "${s}" not found`);
        const skill = parseFrontmatter(readFileSync(p, "utf8"));
        if (skill.data.name !== s) throw new Error(`skill "${s}": name in SKILL.md must equal the folder name`);
        if (skill.data["disable-model-invocation"] === "true") throw new Error(`skill "${s}" has disable-model-invocation and cannot be preloaded`);
        return `### Skill: ${s}\n\n${skill.body.trim()}`;
      }).join("\n\n");
      const personality = section(body, "Personality") || data.description;
      const displayName = /\*\*([^*]+)\*\*/.exec(personality)?.[1] ?? data.name;
      const k = knowledgeFor(root, data.name);
      cards.push({ name: data.name, displayName, description: data.description, model, modelLabel: LABEL[model],
        personality, color: typeof data.color === "string" ? data.color : null, skills, knowledge: k.cards });
      prompts[data.name] = `# Agent: ${data.name}\n\n${body.trim()}\n\n# Preloaded skills\n\n${skillText || "(none)"}\n\n# Knowledge folder: knowledge/${data.name}/${k.text || "\n\n(empty)"}`;
    } catch (e) {
      errors.push(`${file}: ${e.message}`);
    }
  }
  return { cards, prompts, errors };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { cards, prompts, errors } = buildAgents();
  if (errors.length) { console.error("Agent manifest errors:\n  " + errors.join("\n  ")); process.exit(1); }
  const out = join(ROOT, "netlify", "lib", "_generated");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "agents.json"), JSON.stringify(cards, null, 2));
  writeFileSync(join(out, "agents-prompts.json"), JSON.stringify(prompts));
  const size = Object.values(prompts).reduce((a, p) => a + p.length, 0);
  console.log(`agents: ${cards.length} agents, prompts ${Math.round(size / 1024)} KB -> netlify/lib/_generated/`);
}
