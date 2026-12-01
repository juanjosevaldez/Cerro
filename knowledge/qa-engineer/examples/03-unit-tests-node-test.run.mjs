// Example 3: fast, deterministic unit tests with node:test (Vitest syntax is nearly identical:
// describe/it/expect). Tests the scorer's edge cases without a browser or network.
import { test } from "node:test";
import assert from "node:assert/strict";

const { scoreHour, scoreDay } = await import("../../beach-conditions-analyst/examples/scoring.ts");
const beach = { facesDeg: 90 };
const base = { rainPct: 5, rainIn: 0, code: 1, feelsF: 86, windMph: 8, gustMph: 12, windFromDeg: 270, cloudPct: 30, uv: 6, waveFt: 1, wavePeriodS: 8, sstF: 84 };
const day = (date, n, patch = {}) => Array.from({ length: n }, (_, i) => ({ ...base, time: `${date}T${String(i).padStart(2, "0")}:00`, ...(patch[i] ?? {}) }));

test("storm at 2 pm gates 2 pm and 3 pm only", () => {
  const d = scoreDay(day("2026-07-04", 24, { 14: { code: 95 } }), beach, "2026-07-04T06:32", "2026-07-04T20:15");
  const gated = d.hours.filter((h) => h.gated).map((h) => h.time.slice(11));
  assert.deepEqual(gated, ["14:00", "15:00"]);
  assert.equal(d.verdict, "great");                 // morning block is still great
  assert.ok(d.bestWindow.end <= "14:00");
});

test("DST start day (23 hours) does not break windowing", () => {
  // 2026-03-08: clocks jump 02:00 -> 03:00 in America/New_York, so there is no 02:00 hour.
  const hours = day("2026-03-08", 24).filter((h) => h.time.slice(11, 13) !== "02");
  assert.equal(hours.length, 23);
  const d = scoreDay(hours, beach, "2026-03-08T07:35", "2026-03-08T19:22");
  assert.equal(d.hours.length, 8);
  assert.ok(Number.isFinite(d.score));
});

test("rain probability at 6 am (outside the window) is ignored", () => {
  const d = scoreDay(day("2026-07-04", 24, { 6: { rainPct: 90 } }), beach, "2026-07-04T06:32", "2026-07-04T20:15");
  assert.equal(d.score, 100);
});

test("no NaN when marine data is missing", () => {
  const h = scoreHour({ ...base, time: "2026-07-14T10:00", waveFt: undefined, sstF: undefined }, beach, false);
  assert.ok(Number.isFinite(h.score));
});
