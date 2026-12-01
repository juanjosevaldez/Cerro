// WCAG 2.2 AA contrast of the design tokens (Sable's tokens.css): text 4.5:1, UI components and focus rings 3:1.
// Reads src/styles/tokens.css, so a token change that breaks contrast fails here. Light, dark, and
// prefers-contrast: more in both. Text on glass is checked over the worst backdrop (pure white and pure black).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../src/styles/tokens.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Body of the first rule whose header (everything before `{`) matches, found by brace matching. */
function block(header: string | RegExp, from = 0): { body: string; end: number } {
  const re = typeof header === "string" ? new RegExp(header.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{") : new RegExp(header.source + "\\s*\\{", header.flags);
  re.lastIndex = from;
  const m = re.exec(css.slice(from));
  if (!m) throw new Error(`rule not found: ${header}`);
  const start = from + m.index + m[0].length;
  let depth = 1, i = start;
  for (; i < css.length && depth; i++) { if (css[i] === "{") depth++; else if (css[i] === "}") depth--; }
  return { body: css.slice(start, i - 1), end: i };
}
const decls = (body: string): Record<string, string> =>
  Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));

const media = (query: string) => block(`@media ${query}`).body;
const inner = (outerBody: string, header: string) => { const saved = css; void saved; return decls(blockIn(outerBody, header)); };
function blockIn(text: string, header: string): string {
  const i = text.indexOf(header);
  if (i < 0) throw new Error(`rule not found: ${header}`);
  const open = text.indexOf("{", i);
  let depth = 1, j = open + 1;
  for (; j < text.length && depth; j++) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; }
  return text.slice(open + 1, j - 1);
}

const light = decls(block(":root").body);
const darkMedia = inner(media("(prefers-color-scheme: dark)"), ':root:not([data-theme="light"])');
const darkForced = decls(block(':root[data-theme="dark"]').body);
const moreLight = decls(blockIn(media("(prefers-contrast: more)"), ":root"));
const moreDark = inner(media("(prefers-contrast: more) and (prefers-color-scheme: dark)"), ':root:not([data-theme="light"])');

type Theme = Record<string, string>;
const themes: Record<string, Theme> = {
  light,
  dark: { ...light, ...darkMedia },
  "light + more contrast": { ...light, ...moreLight },
  "dark + more contrast": { ...light, ...darkMedia, ...moreDark },
};

function resolve(theme: Theme, name: string, depth = 0): string {
  const v = theme[name];
  if (v === undefined) throw new Error(`token ${name} missing`);
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  return ref && depth < 5 ? resolve(theme, ref[1]!, depth + 1) : v;
}
type RGBA = [number, number, number, number];
function parseColor(v: string): RGBA {
  let m = /^#([0-9a-f]{6})$/i.exec(v);
  if (m) { const n = parseInt(m[1]!, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]; }
  m = /^#([0-9a-f]{3})$/i.exec(v);
  if (m) { const [r, g, b] = m[1]!.split("").map((c) => parseInt(c + c, 16)); return [r!, g!, b!, 1]; }
  const rgba = /^rgba?\(([^)]+)\)$/.exec(v);
  if (rgba) { const p = rgba[1]!.split(",").map((x) => Number(x.trim())); return [p[0]!, p[1]!, p[2]!, p[3] ?? 1]; }
  throw new Error(`cannot parse colour ${v}`);
}
const over = (top: RGBA, bottom: RGBA): RGBA => {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i]! * a + bottom[i]! * (1 - a)).concat(1) as RGBA;
};
const lum = ([r, g, b]: RGBA) => {
  const f = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: RGBA, b: RGBA) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number]; return (hi + 0.05) / (lo + 0.05); };
const col = (t: Theme, name: string) => parseColor(resolve(t, name));

describe("contrast helper", () => {
  it("black on white is 21:1 and #767676 on white is about 4.54:1", () => {
    expect(ratio([0, 0, 0, 1], [255, 255, 255, 1])).toBeCloseTo(21, 5);
    expect(ratio(parseColor("#767676"), [255, 255, 255, 1])).toBeCloseTo(4.54, 1);
  });
  it("the dark and contrast blocks were found (the checks below are not vacuous)", () => {
    for (const [n, b] of Object.entries({ light, darkMedia, darkForced, moreLight, moreDark })) expect(Object.keys(b).length, n).toBeGreaterThan(2);
  });
  it("the forced dark block matches the media-query dark block", () => {
    for (const k of Object.keys(darkMedia)) expect(darkForced[k], k).toBe(darkMedia[k]);
  });
});

const TEXT_PAIRS: [fg: string, bg: string][] = [
  ["--color-text", "--color-bg"], ["--color-text", "--color-surface"],
  ["--color-text-secondary", "--color-surface"], ["--color-text-secondary", "--color-bg"],
  ["--color-accent", "--color-bg"], ["--color-accent", "--color-surface"],       // links and buttons labels on the page
  ["--color-on-accent", "--color-accent"],
  ["--color-danger", "--color-surface"], ["--color-danger", "--color-bg"],
  ["--color-text", "--color-accent-wash"],
  ["--verdict-great-text", "--verdict-great"], ["--verdict-good-text", "--verdict-good"], ["--verdict-fair-text", "--verdict-fair"],
  ["--verdict-poor-text", "--verdict-poor"], ["--verdict-nogo-text", "--verdict-nogo"],
  ["--color-text", "--diff-add-bg"], ["--color-text", "--diff-del-bg"],
];
const UI_PAIRS: [fg: string, bg: string][] = [
  ["--color-border", "--color-surface"], ["--color-border", "--color-bg"],         // input and control edges
  ["--color-accent", "--color-bg"], ["--color-accent", "--color-surface"],         // focus ring
];

for (const [name, theme] of Object.entries(themes)) {
  describe(`WCAG AA, ${name}`, () => {
    for (const [fg, bg] of TEXT_PAIRS) {
      it(`text ${fg} on ${bg} >= 4.5:1`, () => {
        expect(ratio(col(theme, fg), col(theme, bg))).toBeGreaterThanOrEqual(4.5);
      });
    }
    for (const [fg, bg] of UI_PAIRS) {
      it(`UI ${fg} on ${bg} >= 3:1`, () => {
        expect(ratio(col(theme, fg), col(theme, bg))).toBeGreaterThanOrEqual(3);
      });
    }
    it("text on glass (top bar) stays >= 4.5:1 over the worst backdrop (white and black)", () => {
      const fill = col(theme, "--glass-fill");
      for (const backdrop of [[255, 255, 255, 1], [0, 0, 0, 1]] as RGBA[]) {
        expect(ratio(col(theme, "--color-text"), over(fill, backdrop)), `over ${backdrop}`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it("focus ring on glass stays >= 3:1 over the worst backdrop", () => {
      const fill = col(theme, "--glass-fill");
      for (const backdrop of [[255, 255, 255, 1], [0, 0, 0, 1]] as RGBA[]) {
        expect(ratio(col(theme, "--color-accent"), over(fill, backdrop)), `over ${backdrop}`).toBeGreaterThanOrEqual(3);
      }
    });
  });
}

describe("increased contrast makes glass solid", () => {
  it("--glass-fill resolves to the opaque --glass-solid in both schemes", () => {
    for (const n of ["light + more contrast", "dark + more contrast"]) expect(parseColor(resolve(themes[n]!, "--glass-fill"))[3], n).toBe(1);
  });
});
