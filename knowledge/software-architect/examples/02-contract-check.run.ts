// Example 2: enforce the DayResult contract at the module boundary, using the analyst's real scorer output.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertDayResult, type DayResult } from "./contracts.ts";
import { scoreDay } from "../../beach-conditions-analyst/examples/scoring.ts";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`../../open-meteo-integration/examples/fixtures/${n}`, import.meta.url), "utf8"));
const wx = fx("forecast-2-beaches.json")[0], h = wx.hourly;
const hours = h.time.slice(0, 24).map((t: string, i: number) => ({ time: t, rainPct: h.precipitation_probability[i], rainIn: h.precipitation[i],
  code: h.weather_code[i], feelsF: h.apparent_temperature[i], windMph: h.wind_speed_10m[i], gustMph: h.wind_gusts_10m[i],
  windFromDeg: h.wind_direction_10m[i], cloudPct: h.cloud_cover[i], uv: h.uv_index[i] }));   // no marine: weights re-normalise
const d = scoreDay(hours, { facesDeg: 90 }, wx.daily.sunrise[0], wx.daily.sunset[0]);

// Adapter from scorer output to the public contract (this is the code the architect asks for).
const result: DayResult = { date: d.date, verdict: d.verdict, score: d.score, bestWindow: d.bestWindow,
  reasons: ["Mostly cloudy"], uvMax: wx.daily.uv_index_max[0], uvAdvice: "UV 4 – protection needed.",
  waveFtMax: null, waterTempF: null, confidence: "high" };
assertDayResult(result);

// Contract breaks are caught:
assert.throws(() => assertDayResult({ ...result, score: NaN }), /score/);
assert.throws(() => assertDayResult({ ...result, verdict: "ok" }), /verdict/);
assert.throws(() => assertDayResult({ ...result, verdict: "no-go" }), /mismatch/);
assert.throws(() => assertDayResult({ ...result, date: "12/01/2026" }), /date/);
assert.throws(() => assertDayResult({ ...result, reasons: [] }), /reasons/);
console.log("ok: real scorer output satisfies DayResult; 5 contract breaks caught:", JSON.stringify({ v: result.verdict, s: result.score }));
