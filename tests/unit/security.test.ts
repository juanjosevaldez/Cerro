// Allow-list, path traversal, test-mode guard and the agent manifest (Vera's checks, Petra's tests).
import { describe, expect, it } from "vitest";
import { checkReadPath, checkWritePath } from "../../netlify/lib/allowlist.ts";
import { isTestMode, runningOnNetlify } from "../../netlify/lib/env.ts";
import { validateProposalInput } from "../../netlify/lib/proposals.ts";
import { isSuperAdmin } from "../../netlify/lib/auth.ts";

describe("write allow-list", () => {
  it("allows app code, tests and docs", () => {
    for (const p of ["src/scoring/score.ts", "src/ui/day-view.ts", "public/icons/icon-192.png", "tests/unit/x.test.ts", "docs/design/today.md"]) expect(checkWritePath(p)).toEqual({ ok: true });
  });
  it.each([
    ["netlify/functions/agents-chat.mts", "denied"], ["netlify/lib/auth.ts", "denied"], ["netlify.toml", "denied"], ["package.json", "denied"],
    ["package-lock.json", "denied"], [".github/workflows/ci.yml", "denied"], [".claude/agents/orchestrator.md", "denied"],
    ["scripts/build-agents.mjs", "not on allow-list"], ["src/.env.production", "denied"], ["src/../netlify/functions/x.ts", "absolute or traversal"],
    ["../../etc/passwd", "absolute or traversal"], ["/src/a.ts", "absolute or traversal"], ["src//a.ts", "not normalised"], ["src/./a.ts", "not normalised"],
    ["src%2f..%2fnetlify/x.ts", "forbidden characters or encoding"], ["src\\..\\netlify\\x.ts", "forbidden characters or encoding"],
    ["public/sw.js", "not on allow-list"], ["docs/security-threat-model.md", "not on allow-list"], ["README.md", "not on allow-list"],
  ])("blocks %s (%s)", (p, why) => {
    const r = checkWritePath(p);
    expect(r.ok).toBe(false);
    if (!r.ok && why !== "not on allow-list") expect(r.why).toBe(why);
  });
  it("scripts/ is denied (deny wins)", () => expect(checkWritePath("scripts/x.ts")).toEqual({ ok: false, why: "denied" }));
  it("read list excludes secrets and generated prompts", () => {
    expect(checkReadPath(".env").ok).toBe(false);
    expect(checkReadPath("netlify/lib/_generated/agents-prompts.json").ok).toBe(false);
    expect(checkReadPath("netlify/lib/auth.ts").ok).toBe(true);
  });
});

describe("proposal validation", () => {
  it("rejects bad paths, too many files and oversized content", () => {
    expect(validateProposalInput({ title: "t", summary: "", files: [{ path: "netlify.toml", action: "update", content: "x" }] }).ok).toBe(false);
    expect(validateProposalInput({ title: "t", summary: "", files: Array.from({ length: 11 }, (_, i) => ({ path: `docs/${i}.md`, action: "create", content: "x" })) }).ok).toBe(false);
    expect(validateProposalInput({ title: "t", summary: "", files: [{ path: "docs/a.md", action: "create", content: "x".repeat(100_001) }] }).ok).toBe(false);
    expect(validateProposalInput({ title: "", summary: "", files: [{ path: "docs/a.md", action: "create", content: "x" }] }).ok).toBe(false);
    expect(validateProposalInput({ title: "ok", summary: "s", files: [{ path: "docs/a.md", action: "create", content: "x" }] }).ok).toBe(true);
  });
});

describe("super_admin comes only from app_metadata", () => {
  it("ignores user_metadata", () => {
    expect(isSuperAdmin({ app_metadata: { role: "super_admin" } })).toBe(true);
    expect(isSuperAdmin({ app_metadata: {}, ...({ user_metadata: { role: "super_admin" } }) })).toBe(false);
    expect(isSuperAdmin({ app_metadata: { role: "admin" } })).toBe(false);
    expect(isSuperAdmin(null)).toBe(false);
  });
});

describe("test-mode guard", () => {
  it("is off unless BEACHDAY_TEST_MODE=1", () => expect(isTestMode({})).toBe(false));
  it("is on locally", () => expect(isTestMode({ BEACHDAY_TEST_MODE: "1" })).toBe(true));
  it.each([{ CONTEXT: "production" }, { NETLIFY: "true" }, { SITE_ID: "abc" }, { AWS_LAMBDA_FUNCTION_NAME: "f" }, { CONTEXT: "deploy-preview" }, { NETLIFY_DEV: "true" }])(
    "is refused on Netlify: %o", (extra) => {
      expect(runningOnNetlify(extra)).toBe(true);
      expect(isTestMode({ BEACHDAY_TEST_MODE: "1", ...extra })).toBe(false);
    });
});
