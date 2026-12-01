// Reference implementation of the Beach Day scoring model (docs/01-beach-day-scoring.md §1.4).
// Pure functions: no I/O, no clock, no device time zone.
export type HourIn = {
  time: string;            // local "YYYY-MM-DDTHH:MM" (America/New_York)
  rainPct: number; rainIn: number; code: number; feelsF: number;
  windMph: number; gustMph: number; windFromDeg: number; cloudPct: number; uv: number;
  waveFt?: number; wavePeriodS?: number; sstF?: number;   // undefined beyond the 8-day marine horizon
};
export type Beach = { facesDeg: number };                 // compass bearing the beach faces (east = 90)
export type Factor = "rain" | "waves" | "wind" | "air" | "sun" | "water" | "uv";
export type HourOut = { time: string; score: number; gated: string | null; sub: Partial<Record<Factor, number>> };

export const WEIGHTS: Record<Factor, number> = { rain: 25, waves: 20, wind: 15, air: 15, sun: 10, water: 10, uv: 5 };
const STORM = new Set([95, 96, 99]);
/** Comfort caps (heuristic, docs/01 "Comfort caps"; mirrors src/scoring/score.ts). Comfort limits only, not a rip-current proxy (D2). */
export const CAP_CORE_AT_ZERO = 49;   // worst of rain/waves/wind/air at 0 -> hour <= 49 ("poor")
export const CAP_SUN_AT_ZERO = 60;    // fully overcast -> hour <= 60 ("fair")

const clamp = (x: number) => Math.max(0, Math.min(100, x));
/** 100 at or below `good`, 0 at or above `bad`, linear between. */
export const rampDown = (v: number, good: number, bad: number) => clamp(((bad - v) / (bad - good)) * 100);
/** 100 inside [lo, hi], falling linearly to 0 at zeroLo / zeroHi. */
export const band = (v: number, zeroLo: number, lo: number, hi: number, zeroHi: number) =>
  v < lo ? clamp(((v - zeroLo) / (lo - zeroLo)) * 100) : v > hi ? rampDown(v, hi, zeroHi) : 100;

export function isOnshore(windFromDeg: number, facesDeg: number): boolean {
  const d = Math.abs(((windFromDeg - facesDeg + 540) % 360) - 180);   // angle between wind source and facing
  return d <= 60;
}

export function scoreHour(h: HourIn, beach: Beach, prevHourStorm: boolean): HourOut {
  // Hard gates first (thunderstorm + the hour after, heat danger, very rough sea, gale gusts).
  let gated: string | null = null;
  if (STORM.has(h.code)) gated = "Thunderstorm";
  else if (prevHourStorm) gated = "Thunderstorm nearby (wait 30 min after thunder)";
  else if (h.feelsF >= 103) gated = "Dangerous heat";
  else if ((h.waveFt ?? 0) >= 6) gated = "Very rough sea";
  else if (h.gustMph >= 39) gated = "Gale-force gusts";

  // A factor with a missing or NaN input is skipped (weights re-normalise), never scored as the worst case.
  const ok = Number.isFinite;
  const sub: Partial<Record<Factor, number>> = {};
  if (ok(h.rainPct) || ok(h.rainIn))
    sub.rain = Math.min(ok(h.rainPct) ? rampDown(h.rainPct, 10, 70) : 100, ok(h.rainIn) ? rampDown(h.rainIn, 0, 0.1) : 100);
  if (ok(h.windMph) || ok(h.gustMph))
    sub.wind = Math.min(ok(h.windMph) ? band(h.windMph, -20, 4, 12, 25) /* calm still scores 83+ */ : 100, ok(h.gustMph) ? rampDown(h.gustMph, 18, 35) : 100);
  if (ok(h.feelsF)) sub.air = band(h.feelsF, 65, 78, 90, 103);
  if (ok(h.cloudPct)) sub.sun = rampDown(h.cloudPct, 50, 100);
  if (ok(h.uv)) sub.uv = rampDown(h.uv, 7, 11);
  if (h.waveFt !== undefined && ok(h.waveFt)) {
    let w = rampDown(h.waveFt, 2, 5);
    if (h.waveFt >= 1.5 && (h.wavePeriodS ?? 99) < 6) w -= 15;                 // short-period chop
    if (h.windMph >= 10 && ok(h.windFromDeg) && isOnshore(h.windFromDeg, beach.facesDeg)) w -= 10;  // onshore wind adds chop
    sub.waves = clamp(w);
  }
  if (h.sstF !== undefined && ok(h.sstF)) sub.water = band(h.sstF, 68, 78, 86, 95);

  // Weighted mean over the factors we have (re-normalised when marine data is missing).
  let sum = 0, wsum = 0;
  for (const [f, v] of Object.entries(sub) as [Factor, number][]) { sum += v * WEIGHTS[f]; wsum += WEIGHTS[f]; }
  // Comfort caps: a weighted mean lets one bad factor hide behind good ones; the lower cap wins.
  const core = Math.min(sub.rain ?? 100, sub.waves ?? 100, sub.wind ?? 100, sub.air ?? 100);
  const cap = Math.min(CAP_CORE_AT_ZERO + (100 - CAP_CORE_AT_ZERO) * (core / 100),
    CAP_SUN_AT_ZERO + (100 - CAP_SUN_AT_ZERO) * ((sub.sun ?? 100) / 100));
  const score = gated || wsum === 0 ? 0 : Math.round(Math.min(sum / wsum, cap));
  return { time: h.time, score, gated, sub };
}

export type Verdict = "great" | "good" | "fair" | "poor" | "no-go";
export const verdictFor = (score: number): Verdict =>
  score >= 85 ? "great" : score >= 70 ? "good" : score >= 50 ? "fair" : score >= 1 ? "poor" : "no-go";

export function scoreDay(hours: HourIn[], beach: Beach, sunrise: string, sunset: string, windowStart = "09:00", windowEnd = "17:00") {
  const day = hours[0].time.slice(0, 10);
  const start = [`${day}T${windowStart}`, sunrise].sort()[1];   // later of the two
  const end = [`${day}T${windowEnd}`, sunset].sort()[0];        // earlier of the two
  const scored: HourOut[] = [];
  for (let i = 0; i < hours.length; i++) {
    const prevStorm = i > 0 && STORM.has(hours[i - 1].code);
    scored.push(scoreHour(hours[i], beach, prevStorm));
  }
  const inWindow = scored.filter((h) => h.time >= start && h.time < end);
  // Best contiguous 3-hour block with no gated hour.
  let best: { start: string; end: string; score: number; hours: HourOut[] } | null = null;
  for (let i = 0; i + 3 <= inWindow.length; i++) {
    const block = inWindow.slice(i, i + 3);
    if (block.some((h) => h.gated)) continue;
    const s = Math.round(block.reduce((a, h) => a + h.score, 0) / 3);
    if (!best || s > best.score) best = { start: block[0].time.slice(11), end: addHour(block[2].time).slice(11), score: s, hours: block };
  }
  const score = best ? best.score : 0;
  return { date: day, score, verdict: best ? verdictFor(score) : ("no-go" as Verdict), bestWindow: best && { start: best.start, end: best.end }, block: best?.hours ?? [], hours: inWindow };
}

function addHour(t: string): string {
  const hh = Number(t.slice(11, 13)) + 1;
  return `${t.slice(0, 11)}${String(hh).padStart(2, "0")}:00`;
}
