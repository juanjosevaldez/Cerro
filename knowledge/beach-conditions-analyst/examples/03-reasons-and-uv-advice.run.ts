// Example 3: turn sub-scores into short, honest reasons and EPA-based UV advice.
import assert from "node:assert/strict";
import { type HourOut, type Factor } from "./scoring.ts";

const TEXT: Record<Factor, (v: number) => string> = {
  rain: () => "Showers possible", waves: () => "Choppy water", wind: () => "Windy",
  air: () => "Uncomfortable temperature", sun: () => "Mostly cloudy, less sun", water: () => "Cool water", uv: () => "Very strong sun: use sunscreen",
};

export function reasons(block: HourOut[], max = 3): string[] {
  const gated = block.find((h) => h.gated);
  if (gated) return [`${gated.gated} around ${fmt(gated.time)}`];
  const avg = new Map<Factor, number>();
  for (const f of Object.keys(TEXT) as Factor[]) {
    const vals = block.map((h) => h.sub[f]).filter((v): v is number => v !== undefined);
    if (vals.length) avg.set(f, vals.reduce((a, b) => a + b, 0) / vals.length);
  }
  const weak = [...avg.entries()].filter(([, v]) => v < 70).sort((a, b) => a[1] - b[1]).slice(0, max);
  return weak.length ? weak.map(([f, v]) => TEXT[f](v)) : ["Calm, warm and mostly dry"];
}

// Fewer than 3 forecast hours in the beach window: missing data, not bad weather (docs/01 §1.5).
export const insufficientData = (hoursInWindow: number) => hoursInWindow < 3;
export const INSUFFICIENT_REASON = ["Not enough forecast hours"];

// EPA UV Index bands: 1-2 low, 3-7 protection needed, 8+ extra protection.
export function uvAdvice(uvMax: number): string {
  const n = Math.round(uvMax);
  if (n <= 2) return `UV ${n} – low. Minimal protection needed.`;
  if (n <= 7) return `UV ${n} – protection needed. Shade late morning to mid-afternoon, SPF 15+, hat and sunglasses.`;
  return `UV ${n} – very high. Extra protection: seek shade late morning to mid-afternoon, SPF 15+, hat and sunglasses.`;
}

const fmt = (t: string) => { const h = Number(t.slice(11, 13)); return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`; };

const calm: HourOut = { time: "2026-12-01T10:00", score: 91, gated: null, sub: { rain: 75, waves: 100, wind: 100, air: 100, sun: 72, water: 100, uv: 100 } };
const grey: HourOut = { ...calm, time: "2026-12-01T11:00", sub: { ...calm.sub, sun: 8 } };
assert.deepEqual(reasons([calm, calm, calm]), ["Calm, warm and mostly dry"]);
assert.deepEqual(reasons([calm, grey, grey]), ["Mostly cloudy, less sun"]);
assert.deepEqual(reasons([calm, { ...calm, time: "2026-12-01T14:00", score: 0, gated: "Thunderstorm", sub: {} }]), ["Thunderstorm around 2 pm"]);

assert.ok(insufficientData(2) && !insufficientData(3));
assert.deepEqual(INSUFFICIENT_REASON, ["Not enough forecast hours"]);
assert.equal(uvAdvice(1.4), "UV 1 – low. Minimal protection needed.");
assert.match(uvAdvice(3.65), /^UV 4 – protection needed/);   // real South Beach max, 2026-12-01
assert.match(uvAdvice(10.2), /^UV 10 – very high/);
// Never claim safety.
for (const s of [uvAdvice(1), uvAdvice(9), ...reasons([calm])]) assert.ok(!/safe to swim/i.test(s));
console.log("ok: reasons and UV advice");
