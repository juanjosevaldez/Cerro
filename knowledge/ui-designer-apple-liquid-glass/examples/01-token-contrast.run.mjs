// Example 1: prove every text/background pair in tokens.css meets WCAG AA in light AND dark,
// including text on glass over the worst-case background behind it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseColor as P, ratio, over, tokens } from "./contrast.mjs";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const light = tokens(css, (c) => c.slice(c.indexOf(":root {"), c.indexOf("}")));
const dark = { ...light, ...tokens(css, (c) => c.slice(c.indexOf(':root:not([data-theme="light"])'), c.indexOf("@media (prefers-reduced-motion"))) };

const report = [];
function check(theme, t, fg, bg, min) {
  const r = ratio(P(t[fg]), P(t[bg]));
  report.push(`${theme} ${fg} on ${bg}: ${r.toFixed(2)}:1 (need ${min})`);
  assert.ok(r >= min, report.at(-1));
}
for (const [theme, t] of [["light", light], ["dark", dark]]) {
  check(theme, t, "color-text", "color-bg", 4.5);
  check(theme, t, "color-text", "color-surface", 4.5);
  check(theme, t, "color-text-secondary", "color-surface", 4.5);
  check(theme, t, "color-accent", "color-surface", 4.5);        // accent is used for link/button text
  check(theme, t, "color-border", "color-surface", 3);          // non-text UI contrast (WCAG 1.4.11)
  for (const v of ["great", "good", "fair", "poor", "nogo"]) {
    check(theme, t, `verdict-${v}-text`, `verdict-${v}`, 4.5);  // badge label
    check(theme, t, `verdict-${v}`, "color-surface", 3);        // badge shape against the card
  }
  // Glass: worst case is whatever scrolls underneath. Test text on glass over pure black and pure white.
  for (const under of ["#000000", "#ffffff", t["verdict-great"], t["color-accent"]]) {
    const glass = over(P(t["glass-fill"]), P(under));
    const r = ratio(P(t["color-text"]), glass);
    report.push(`${theme} text on glass over ${under}: ${r.toFixed(2)}:1`);
    assert.ok(r >= 4.5, report.at(-1));
  }
}
console.log(report.join("\n"));
console.log("ok: all token pairs meet WCAG AA in light and dark, including glass worst cases");
