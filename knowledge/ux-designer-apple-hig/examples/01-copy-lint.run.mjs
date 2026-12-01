// Example 1: lint the copy deck against Beach Day's writing rules (HIG Writing + safety decisions).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const deck = JSON.parse(readFileSync(new URL("./copy-deck.json", import.meta.url), "utf8"));
const problems = [];
const forbidden = [/safe to swim/i, /\bperfect\b/i, /click here/i, /\boops\b/i, /uh-oh/i, /rip (current )?risk/i, /\bdanger!/i];

for (const [key, text] of Object.entries(deck)) {
  for (const re of forbidden) if (re.test(text)) problems.push(`${key}: forbidden phrase ${re}`);
  // Sentence case: no Title Case Words after the first (proper nouns allowed).
  // Check each sentence separately: the first word may be capitalised, later words only if proper nouns.
  // Proper nouns and product names (trailing punctuation is stripped before the test).
  const proper = /^(Open-Meteo\.com|National|Weather|Service|NWS|\(NWS|Netlify|UV|SPF|Share|Add|Home|Screen|Beach|Day|Agent|Console|Google)$/;
  for (const sentence of text.replace(/\{[^}]+\}/g, "x").split(/(?<=[.!?–:])\s+/)) {
    const words = sentence.split(/\s+/).slice(1).filter(Boolean);
    if (words.some((w) => /^[A-Z][a-z]/.test(w) && !proper.test(w.replace(/[.,)!?]+$/, "")))) problems.push(`${key}: not sentence case ("${sentence}")`);
  }
  if (key.startsWith("button.") && !/^(Choose|Try|Install|Commit|Cancel|Retry|Refresh|Not now)\b/.test(text)) problems.push(`${key}: button should start with a verb`);
  if (text.length > 140) problems.push(`${key}: too long (${text.length})`);
}
// Required on every forecast screen (D2 + Open-Meteo CC BY 4.0).
for (const k of ["footer.attribution", "footer.disclaimer", "footer.ripLink"]) if (!deck[k]) problems.push(`missing ${k}`);
// Errors say what to do next (HIG: "be clear about what someone can do to fix it").
if (!/try again|retry/i.test(deck["state.error"])) problems.push("state.error has no next step");
// Approve copy names the consequence (D3: commits go straight to production).
if (!/live app/.test(deck["console.approve.body"])) problems.push("approve body must say it changes the live app");

assert.deepEqual(problems, []);

// Prove the linter catches bad copy.
const bad = { "today.verdict.great": "Perfect! Safe To Swim", "button.ok": "Let's do it!", "state.error": "Oops, something broke." };
let caught = 0;
for (const [k, t] of Object.entries(bad)) for (const re of forbidden) if (re.test(t)) caught++;
assert.ok(caught >= 3);
console.log(`ok: ${Object.keys(deck).length} strings pass; bad sample caught ${caught} problems`);
