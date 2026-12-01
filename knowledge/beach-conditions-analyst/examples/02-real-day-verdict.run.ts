// Example 2: score a REAL day (South Beach, 2026-12-01) from the recorded Open-Meteo responses.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scoreDay, type HourIn } from "./scoring.ts";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`../../open-meteo-integration/examples/fixtures/${n}`, import.meta.url), "utf8"));
const wx = fx("forecast-2-beaches.json")[0];
const sea = fx("marine-south-beach.json");
const h = wx.hourly, m = sea.hourly;

const hours: HourIn[] = [];
for (let i = 0; i < 24; i++) {
  assert.equal(h.time[i], m.time[i]);   // both requested in America/New_York -> aligned by index
  hours.push({
    time: h.time[i], rainPct: h.precipitation_probability[i], rainIn: h.precipitation[i], code: h.weather_code[i],
    feelsF: h.apparent_temperature[i], windMph: h.wind_speed_10m[i], gustMph: h.wind_gusts_10m[i],
    windFromDeg: h.wind_direction_10m[i], cloudPct: h.cloud_cover[i], uv: h.uv_index[i],
    waveFt: m.wave_height[i], wavePeriodS: m.wave_period[i], sstF: m.sea_surface_temperature[i] * 9 / 5 + 32, // SST is °C
  });
}

const day = scoreDay(hours, { facesDeg: 90 }, wx.daily.sunrise[0], wx.daily.sunset[0]);
console.log(JSON.stringify({ score: day.score, verdict: day.verdict, bestWindow: day.bestWindow,
  hours: day.hours.map((x) => `${x.time.slice(11)}=${x.score}`).join(" ") }));

assert.equal(day.date, "2026-12-01");
assert.equal(day.hours.length, 8);                        // 09:00..16:00 inside sunrise 06:50 / sunset 17:28
assert.ok(day.hours.every((x) => x.gated === null));      // no storms that day
assert.deepEqual(day.bestWindow, { start: "09:00", end: "12:00" });
assert.equal(day.score, 80);
assert.equal(day.verdict, "good");                        // calm sea, but the sun cap holds grey hours at about 60 ("fair")
// The weakest factor in the best block is sun (64-96% cloud): the reasons must mention it.
const avg = (f: "sun" | "rain" | "waves") => day.block.reduce((a, x) => a + (x.sub[f] ?? 0), 0) / day.block.length;
assert.ok(avg("sun") < 70 && avg("waves") === 100);
// Comfort caps (docs/01): without them this grey day scored 92 "great"; the sun cap (60 + 40 x sun/100) brings it to 80.
assert.ok(day.hours.some((x) => x.score <= 63));          // 9 am is 63, the grey afternoon hours are 60
console.log("ok: real day scored", day.score, day.verdict, `${day.bestWindow!.start}-${day.bestWindow!.end}`);
