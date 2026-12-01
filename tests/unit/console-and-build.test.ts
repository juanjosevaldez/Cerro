// Diff view, agent manifest and copy rules.
import { describe, expect, it } from "vitest";
import { diffLines, diffStats, withContext } from "../../src/console/diff.ts";
// @ts-expect-error plain JS build script
import { buildAgents, parseFrontmatter, resolveModel } from "../../scripts/build-agents.mjs";
import { COPY } from "../../src/copy.ts";

describe("diff", () => {
  it("marks added and removed lines with line numbers", () => {
    const d = diffLines("a\nb\nc\n", "a\nB\nc\nd\n");
    expect(d.map((l) => `${l.op}:${l.text}`)).toEqual(["same:a", "del:b", "add:B", "same:c", "add:d"]);
    expect(diffStats(d)).toEqual({ added: 2, removed: 1 });
    expect(diffLines(null, "x")).toEqual([{ op: "add", text: "x", oldNo: null, newNo: 1 }]);
    expect(diffLines("x", null)).toEqual([{ op: "del", text: "x", oldNo: 1, newNo: null }]);
  });
  it("collapses unchanged lines", () => {
    const before = Array.from({ length: 30 }, (_, i) => `l${i}`).join("\n");
    const after = before.replace("l15", "L15");
    const c = withContext(diffLines(before, after), 2);
    expect(c[0]).toEqual({ op: "hunk", text: "… 13 unchanged lines …" });
    expect(c.filter((l) => l.op === "add")).toHaveLength(1);
  });
});

describe("agent manifest", () => {
  it("maps model aliases to the brief's API ids", () => {
    expect(resolveModel("opus")).toBe("claude-opus-5-5");
    expect(resolveModel("sonnet")).toBe("claude-sonnet-5-5");
    expect(resolveModel("haiku")).toBe("claude-haiku-5-5");
    expect(resolveModel(undefined)).toBe("claude-opus-5-5");
    expect(() => resolveModel("gpt-9")).toThrow();
  });
  it("parses frontmatter lists and quoted strings", () => {
    const { data, body } = parseFrontmatter('---\nname: x\ndescription: "a: b"\nskills:\n  - one\n  - two\n---\n\n## Personality\nHi');
    expect(data).toEqual({ name: "x", description: "a: b", skills: ["one", "two"] });
    expect(body).toBe("## Personality\nHi");
  });
  it("builds all 13 agents with personality, skills and knowledge; prompts include body, skills and knowledge", () => {
    const { cards, prompts, errors } = buildAgents();
    expect(errors).toEqual([]);
    expect(cards).toHaveLength(13);
    const marina = cards.find((c: any) => c.name === "orchestrator");
    expect(marina.displayName).toBe("Marina"); expect(marina.model).toBe("claude-opus-5-5");
    expect(cards.find((c: any) => c.name === "open-meteo-integration").model).toBe("claude-haiku-5-5");
    expect(cards.find((c: any) => c.name === "qa-engineer").model).toBe("claude-sonnet-5-5");
    for (const c of cards) { expect(c.personality.length).toBeGreaterThan(20); expect(c.knowledge.length).toBeGreaterThan(0); }
    const p = prompts["beach-conditions-analyst"];
    expect(p).toContain("## Personality"); expect(p).toContain("### Skill: beach-scoring-model".split(":")[0]);
    expect(p).toContain("knowledge/beach-conditions-analyst/docs/epa-uv-index.md");
  });
});

describe("copy", () => {
  it("never promises safety and uses no interjections", () => {
    for (const v of Object.values(COPY)) { expect(v).not.toMatch(/safe to swim|oops|uh-oh|perfect/i); }
  });
});
