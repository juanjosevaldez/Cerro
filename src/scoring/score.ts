// Beach Day scoring model (docs/01-beach-day-scoring.md §1.4). Pure functions: no I/O, no clock,
// no device time zone. Based on the analyst's reference implementation in
// knowledge/beach-conditions-analyst/examples/scoring.ts. Thresholds marked (heuristic) in the spec.
import type { Beach, DayIn, DayResult, Factor, HourIn, HourResult, Verdict } from "./types.ts";

export const WEIGHTS: Record<Factor, number> = { rain: 25, waves: 20, wind: 15, air: 15, sun: 10, water: 10, uv: 5 };
export const STORM_CODES = new Set([95, 96, 99]);

const clamp = (x: number) => Math.max(0, Math.min(100, x));
/** 100 at or below `good`, 0 at or above `bad`, linear between. */
export const rampDown = (v: number, good: number, bad: number) => clamp(((bad - v) / (bad - good)) * 100);
/** 100 inside [lo, hi], falling linearly to 0 at zeroLo / zeroHi. */
export const band = (v: number, zeroLo: number, lo: number, hi: number, zeroHi: number) =>
  v < lo ? clamp(((v - zeroLo) / (lo - zeroLo)) * 100) : v > hi ? rampDown(v, hi, zeroHi) : 100;

/** True when the wind blows from the sea toward the beach (within ±60° of the facing direction). */
export function isOnshore(windFromDeg: number, facesDeg: number): boolean {
  const d = Math.abs(((windFromDeg - facesDeg + 540) % 360) - 180);
  return d <= 60;
}

const num = (v: number) => (Number.isFinite(v) ? v : 0);

export function scoreHour(h: HourIn, beach: Pick<Beach, "facesDeg">, prevHourStorm: boolean): HourResult {
  let gated: string | null = null;
  if (STORM_CODES.has(h.code)) gated = "Thunderstorm";
  else if (prevHourStorm) gated = "Thunderstorm nearby";
  else if (h.feelsF >= 103) gated = "Dangerous heat";
  else if ((h.waveFt ?? 0) >= 6) gated = "Very rough sea";
  else if (h.gustMph >= 39) gated = "Gale-force gusts";

  const sub: Partial<Record<Factor, number>> = {
    rain: Math.min(rampDown(num(h.rainPct), 10, 70), rampDown(num(h.rainIn), 0, 0.1)),
    wind: Math.min(band(num(h.windMph), -20, 4, 12, 25), rampDown(num(h.gustMph), 18, 35)),
    air: band(num(h.feelsF), 65, 78, 90, 103),
    sun: rampDown(num(h.cloudPct), 50, 100),
    uv: rampDown(num(h.uv), 7, 11),
  };
  if (h.waveFt !== undefined && Number.isFinite(h.waveFt)) {
    let w = rampDown(h.waveFt, 2, 5);
    if (h.waveFt >= 1.5 && (h.wavePeriodS ?? 99) < 6) w -= 15;                // short-period chop
    if (h.windMph >= 10 && isOnshore(h.windFromDeg, beach.facesDeg)) w -= 10; // onshore wind adds chop
    sub.waves = clamp(w);
  }
  if (h.sstF !== undefined && Number.isFinite(h.sstF)) sub.water = band(h.sstF, 68, 78, 86, 95);

  // Weighted mean over the factors we have (re-normalised when marine data is missing).
  let sum = 0, wsum = 0;
  for (const [f, v] of Object.entries(sub) as [Factor, number][]) { sum += v * WEIGHTS[f]; wsum += WEIGHTS[f]; }
  const score = gated ? 0 : Math.round(sum / wsum);
  return {
    time: h.time, score, gated, sub,
    airF: h.airF, feelsF: h.feelsF, rainPct: h.rainPct, windMph: h.windMph, gustMph: h.gustMph, uv: h.uv,
    cloudPct: h.cloudPct, waveFt: h.waveFt ?? null, code: h.code,
  };
}

export const verdictFor = (score: number): Verdict =>
  score >= 85 ? "great" : score >= 70 ? "good" : score >= 50 ? "fair" : score >= 1 ? "poor" : "no-go";

/** "14:00" or "2026-12-01T14:00" -> "2 pm". */
export function formatHour(t: string): string {
  const hh = Number(t.length > 5 ? t.slice(11, 13) : t.slice(0, 2));
  return `${hh % 12 || 12} ${hh < 12 || hh === 24 ? "am" : "pm"}`;
}

function nextHour(t: string): string {
  const hh = Number(t.slice(11, 13)) + 1;
  return `${String(hh).padStart(2, "0")}:00`;
}

// EPA UV Index bands: 1–2 low, 3–7 protection needed, 8+ extra protection (knowledge/beach-conditions-analyst/docs/epa-uv-index.md).
export function uvAdvice(uvMax: number): string {
  const n = Math.max(0, Math.round(num(uvMax)));
  if (n <= 2) return `UV ${n} – low. Minimal protection needed.`;
  if (n <= 7) return `UV ${n} – protection needed. Shade late morning to mid-afternoon, SPF 15+, hat and sunglasses.`;
  return `UV ${n} – very high. Extra protection: seek shade late morning to mid-afternoon, SPF 15+, hat and sunglasses.`;
}

/** Confidence by lead time (heuristic): days 0–2 high, 3–4 medium, 5+ low. */
export function confidenceFor(dayIndex: number): DayResult["confidence"] {
  return dayIndex <= 2 ? "high" : dayIndex <= 4 ? "medium" : "low";
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Short, plain reasons for the weakest factors in the chosen block (never claims safety). */
export function reasonsFor(block: HourResult[], allHours: HourResult[], max = 3): string[] {
  const out: string[] = [];
  const storm = allHours.find((h) => h.gated === "Thunderstorm");
  if (storm) out.push(`Thunderstorms likely around ${formatHour(storm.time)}`);
  const otherGate = allHours.find((h) => h.gated && h.gated !== "Thunderstorm" && h.gated !== "Thunderstorm nearby");
  if (otherGate) out.push(`${otherGate.gated} around ${formatHour(otherGate.time)}`);
  if (!block.length) return out.length ? out.slice(0, max) : ["No good 3-hour window in daylight"];

  const factorAvg = new Map<Factor, number>();
  for (const f of Object.keys(WEIGHTS) as Factor[]) {
    const vals = block.map((h) => h.sub[f]).filter((v): v is number => v !== undefined);
    if (vals.length) factorAvg.set(f, avg(vals));
  }
  const text: Record<Factor, () => string> = {
    rain: () => `Rain chance up to ${Math.round(Math.max(...block.map((h) => h.rainPct)))}%`,
    waves: () => `Choppy water: waves up to ${round1(Math.max(...block.map((h) => h.waveFt ?? 0)))} ft`,
    wind: () => `Windy: gusts to ${Math.round(Math.max(...block.map((h) => h.gustMph)))} mph`,
    air: () => {
      const f = Math.round(avg(block.map((h) => h.feelsF)));
      return f < 78 ? `Cool: feels like ${f} °F` : `Hot: feels like ${f} °F`;
    },
    sun: () => "Mostly cloudy",
    water: () => "Cool water",
    uv: () => "Very strong sun",
  };
  const weak = [...factorAvg.entries()].filter(([, v]) => v < 70).sort((a, b) => a[1] - b[1]);
  for (const [f] of weak) if (out.length < max) out.push(text[f]());
  if (!out.length) out.push("Calm, warm and mostly dry");
  return out.slice(0, max);
}

/**
 * Score one local day. `dayIndex` is 0 for today (used for confidence).
 * Window: 9:00–17:00 local, clipped to sunrise/sunset. Verdict from the best contiguous
 * 3-hour block with no gated hour. Handles 23/25-hour DST days because it never assumes 24 hours.
 */
export function scoreDay(day: DayIn, beach: Pick<Beach, "facesDeg">, dayIndex: number,
  windowStart = "09:00", windowEnd = "17:00"): DayResult {
  const d = day.date;
  const startCandidates = [`${d}T${windowStart}`, day.sunrise].filter(Boolean).sort();
  const endCandidates = [`${d}T${windowEnd}`, day.sunset].filter(Boolean).sort();
  const start = startCandidates[startCandidates.length - 1];
  const end = endCandidates[0];

  const scored: HourResult[] = [];
  for (let i = 0; i < day.hours.length; i++) {
    const prevStorm = i > 0 && STORM_CODES.has(day.hours[i - 1].code);
    scored.push(scoreHour(day.hours[i], beach, prevStorm));
  }
  const inWindow = scored.filter((h) => h.time >= start && h.time < end);

  let best: { start: string; end: string; score: number; hours: HourResult[] } | null = null;
  for (let i = 0; i + 3 <= inWindow.length; i++) {
    const block = inWindow.slice(i, i + 3);
    if (block.some((h) => h.gated)) continue;
    const s = Math.round(avg(block.map((h) => h.score)));
    if (!best || s > best.score) best = { start: block[0].time.slice(11), end: nextHour(block[2].time), score: s, hours: block };
  }

  const score = best ? best.score : 0;
  const waves = day.hours.map((h) => h.waveFt).filter((v): v is number => v !== undefined && Number.isFinite(v));
  const ssts = inWindow.length ? day.hours.filter((h) => h.time >= start && h.time < end) : day.hours;
  const sstVals = ssts.map((h) => h.sstF).filter((v): v is number => v !== undefined && Number.isFinite(v));
  const dayUv = Number.isFinite(day.uvMax) ? day.uvMax : Math.max(0, ...day.hours.map((h) => num(h.uv)));
  const hasMarine = waves.length > 0;

  return {
    date: d,
    verdict: best ? verdictFor(score) : "no-go",
    score,
    bestWindow: best && { start: best.start, end: best.end },
    reasons: reasonsFor(best?.hours ?? [], inWindow),
    uvMax: round1(dayUv),
    uvAdvice: uvAdvice(dayUv),
    waveFtMax: hasMarine ? round1(Math.max(...waves)) : null,
    waterTempF: sstVals.length ? Math.round(avg(sstVals)) : null,
    // Missing marine data lowers confidence to "low" (spec test case 4).
    confidence: hasMarine ? confidenceFor(dayIndex) : "low",
    dailyAverage: inWindow.length ? Math.round(avg(inWindow.map((h) => h.score))) : 0,
    hours: inWindow,
  };
}
