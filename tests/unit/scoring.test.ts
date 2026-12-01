// Scoring test cases from docs/01 §1.4 and docs/05 §5.1 (Coral's model, Petra's tests).
import { describe, expect, it } from "vitest";
import { band, isOnshore, rampDown, scoreDay, scoreHour, uvAdvice, verdictFor } from "../../src/scoring/score.ts";
import type { DayIn, HourIn } from "../../src/scoring/types.ts";

const beach = { facesDeg: 90 };
const hour = (time: string, o: Partial<HourIn> = {}): HourIn => ({
  time, rainPct: 0, rainIn: 0, code: 1, feelsF: 84, airF: 84, windMph: 8, gustMph: 12, windFromDeg: 270,
  cloudPct: 30, uv: 6, waveFt: 1, wavePeriodS: 8, sstF: 82, ...o,
});
const day = (date: string, f: (h: number) => Partial<HourIn> = () => ({}), hours = 24, uvMax = 9): DayIn => ({
  date, sunrise: `${date}T07:00`, sunset: `${date}T18:30`, uvMax,
  hours: Array.from({ length: hours }, (_, h) => hour(`${date}T${String(h).padStart(2, "0")}:00`, f(h))),
});

describe("ramps", () => {
  it("rampDown and band edges", () => {
    expect(rampDown(10, 10, 70)).toBe(100); expect(rampDown(70, 10, 70)).toBe(0); expect(rampDown(40, 10, 70)).toBe(50);
    expect(band(84, 65, 78, 90, 103)).toBe(100); expect(band(65, 65, 78, 90, 103)).toBe(0); expect(band(103, 65, 78, 90, 103)).toBe(0);
  });
  it("onshore detection uses ±60° of the facing direction", () => {
    expect(isOnshore(90, 90)).toBe(true); expect(isOnshore(150, 90)).toBe(true); expect(isOnshore(151, 90)).toBe(false); expect(isOnshore(270, 90)).toBe(false);
    expect(isOnshore(350, 270)).toBe(false); expect(isOnshore(300, 270)).toBe(true);
  });
  it("verdict bands", () => {
    expect(verdictFor(85)).toBe("great"); expect(verdictFor(84)).toBe("good"); expect(verdictFor(70)).toBe("good");
    expect(verdictFor(69)).toBe("fair"); expect(verdictFor(50)).toBe("fair"); expect(verdictFor(49)).toBe("poor"); expect(verdictFor(0)).toBe("no-go");
  });
});

describe("spec cases", () => {
  it("1: clear, 84 °F, UV 9, 1 ft waves, 8 mph, SST 82 -> great with UV advice", () => {
    const r = scoreDay(day("2026-07-04", () => ({ uv: 9 })), beach, 0);
    expect(r.verdict).toBe("great");
    expect(r.uvAdvice).toMatch(/^UV 9 – very high/);
    expect(r.confidence).toBe("high");
    expect(r.waveFtMax).toBe(1);
  });
  it("2: thunderstorm at 14:00 -> afternoon no-go, best window before 13:00, storm reason first", () => {
    const r = scoreDay(day("2026-07-04", (h) => (h === 14 ? { code: 95 } : {})), beach, 0);
    const at = (t: string) => r.hours.find((h) => h.time.endsWith(t))!;
    expect(at("T14:00").gated).toBe("Thunderstorm");
    expect(at("T15:00").gated).toBe("Thunderstorm nearby");      // the hour after a storm
    expect(r.bestWindow!.end <= "13:00" || r.bestWindow!.start >= "16:00").toBe(true);
    expect(r.reasons[0]).toBe("Thunderstorms likely around 2 pm");
    expect(r.verdict).toBe("great");                               // the morning is still great
  });
  // Decided by the analyst: a comfort cap (docs/01 §1.4) holds an hour with a zero-point factor at 49 or less.
  it("3: waves 5 ft, period 5 s, onshore 20 mph -> poor with choppy reason", () => {
    const r = scoreDay(day("2026-07-04", () => ({ waveFt: 5, wavePeriodS: 5, windMph: 20, gustMph: 30, windFromDeg: 90 })), beach, 0);
    expect(r.verdict).toBe("poor");
    expect(r.score).toBe(49);
    expect(r.reasons.join(" ")).toMatch(/Windy: gusts to 30 mph/);
    expect(r.reasons.join(" ")).toMatch(/Choppy water: waves up to 5 ft/);
  });
  it("4: marine data missing -> waveFtMax null, re-normalised weights, confidence low", () => {
    const r = scoreDay(day("2026-07-12", () => ({ waveFt: undefined, wavePeriodS: undefined, sstF: undefined })), beach, 1);
    expect(r.waveFtMax).toBeNull(); expect(r.waterTempF).toBeNull();
    expect(r.confidence).toBe("low");
    expect(r.score).toBeGreaterThan(85);   // no penalty just for missing data
    expect(Number.isNaN(r.score)).toBe(false);
  });
  it("5: apparent temp 104 °F -> no-go (heat gate)", () => {
    const r = scoreDay(day("2026-07-04", () => ({ feelsF: 104 })), beach, 0);
    expect(r.verdict).toBe("no-go"); expect(r.bestWindow).toBeNull();
    expect(r.reasons[0]).toMatch(/Dangerous heat/);
  });
  it("6: DST days with 23 and 25 hours are handled", () => {
    const spring = scoreDay(day("2026-03-08", () => ({}), 23), beach, 0);
    const fall = scoreDay(day("2026-11-01", () => ({}), 25), beach, 0);
    expect(spring.hours.length).toBeGreaterThan(0); expect(fall.hours.length).toBeGreaterThan(0);
    expect(spring.verdict).toBe("great"); expect(fall.verdict).toBe("great");
  });
  it("7: 60% rain only at 06:00 (outside the window) -> no penalty", () => {
    const dry = scoreDay(day("2026-07-04"), beach, 0);
    const early = scoreDay(day("2026-07-04", (h) => (h === 6 ? { rainPct: 60 } : {})), beach, 0);
    expect(early.score).toBe(dry.score);
  });
});

describe("comfort caps", () => {
  it("70% rain all day is poor, not good (the weighted mean alone gives 75)", () => {
    const r = scoreDay(day("2026-07-04", () => ({ rainPct: 70 })), beach, 0);
    expect(r.verdict).toBe("poor"); expect(r.score).toBe(49);
  });
  it("calm, warm but fully overcast day is fair, not great", () => {
    const r = scoreDay(day("2026-12-01", () => ({ cloudPct: 100 })), beach, 0);
    expect(r.verdict).toBe("fair"); expect(r.score).toBe(60);
    expect(r.reasons).toContain("Mostly cloudy, less sun");
  });
  it("75% cloud caps at good; 50% cloud stays great", () => {
    expect(scoreDay(day("2026-12-01", () => ({ cloudPct: 75 })), beach, 0).verdict).toBe("good");
    expect(scoreDay(day("2026-12-01", () => ({ cloudPct: 50 })), beach, 0).verdict).toBe("great");
  });
  it("very warm water is not described as cool", () => {
    const r = scoreDay(day("2026-08-01", () => ({ sstF: 91 })), beach, 0);
    expect(r.reasons.join(" ")).not.toMatch(/Cool water/);
  });
});

describe("reason wording", () => {
  it("uses the reviewed strings, each under 40 characters", () => {
    const water = scoreDay(day("2026-07-04", () => ({ sstF: 72 })), beach, 0).reasons;
    expect(water).toContain("Cool water: 72 °F");
    const noSst = scoreHour(hour("2026-07-04T10:00", { sstF: undefined }), beach, false);
    expect(noSst.sub.water).toBeUndefined();
    const uv = scoreDay(day("2026-07-04", () => ({ uv: 12 })), beach, 0).reasons;
    expect(uv).toContain("Very strong sun: use sunscreen");
    for (const r of [...water, ...uv, "Mostly cloudy, less sun", "Water temperature unavailable", "Not enough forecast hours"]) expect(r.length).toBeLessThan(40);
  });
  it("calm day gives a single reason", () => {
    expect(scoreDay(day("2026-07-04"), beach, 0).reasons).toEqual(["Calm, warm and mostly dry"]);
  });
});

describe("insufficient data", () => {
  it("fewer than 3 window hours -> no-go, no window, flagged, own reason", () => {
    const d = day("2026-07-04", () => ({}), 11);   // hours 00:00-10:00: only 9:00 and 10:00 are in the window
    const r = scoreDay(d, beach, 7);
    expect(r.insufficientData).toBe(true);
    expect(r.verdict).toBe("no-go"); expect(r.bestWindow).toBeNull(); expect(r.score).toBe(0);
    expect(r.reasons).toEqual(["Not enough forecast hours"]);
    expect(r).toMatchObject({ insufficientData: true, verdict: "no-go", score: 0, bestWindow: null, reasons: ["Not enough forecast hours"] });
  });
  it("normal days do not carry the key at all", () => {
    expect("insufficientData" in scoreDay(day("2026-07-04"), beach, 0)).toBe(false);
  });
  it("no hours at all is also flagged", () => {
    const r = scoreDay(day("2026-07-04", () => ({}), 0), beach, 0);
    expect(r.insufficientData).toBe(true); expect(r.reasons).toEqual(["Not enough forecast hours"]);
  });
  it("exactly 3 hours is enough; a gated day is not 'insufficient'", () => {
    expect(scoreDay(day("2026-07-04", () => ({}), 12), beach, 0).insufficientData).toBeUndefined();
    const hot = scoreDay(day("2026-07-04", () => ({ feelsF: 104 })), beach, 0);
    expect(hot.verdict).toBe("no-go"); expect(hot.insufficientData).toBeUndefined();
  });
});

describe("insufficientData contract (ADR 0005)", () => {
  it("every insufficientData day has bestWindow null, score 0, verdict no-go; no other day sets the flag", () => {
    let flagged = 0;
    for (const hours of [0, 1, 5, 9, 10, 11, 12, 13, 18, 24]) {
      for (const sunset of ["18:30", "09:30", "11:00"]) {
        const d = day("2026-07-04", () => ({}), hours); d.sunset = `2026-07-04T${sunset}`;
        const r = scoreDay(d, beach, 1);
        if (r.insufficientData) { flagged++; expect(r.bestWindow, `${hours}h sunset ${sunset}`).toBeNull(); expect(r.score).toBe(0); expect(r.verdict).toBe("no-go"); }
        else { expect("insufficientData" in r).toBe(false); expect(r.bestWindow).not.toBeNull(); }
      }
    }
    expect(flagged).toBeGreaterThan(0);
  });
});

describe("gates and helpers", () => {
  it("rough sea and gale gusts gate the hour", () => {
    expect(scoreHour(hour("2026-07-04T10:00", { waveFt: 6 }), beach, false).gated).toBe("Very rough sea");
    expect(scoreHour(hour("2026-07-04T10:00", { gustMph: 39 }), beach, false).gated).toBe("Gale-force gusts");
  });
  it("never returns NaN for missing or NaN inputs", () => {
    const r = scoreDay(day("2026-07-04", () => ({ rainPct: NaN, feelsF: NaN, windMph: NaN, gustMph: NaN, cloudPct: NaN, uv: NaN, waveFt: NaN, sstF: NaN })), beach, 0);
    expect(JSON.stringify(r)).not.toMatch(/NaN/); expect(Number.isFinite(r.score)).toBe(true);
  });
  it("confidence by lead time", () => {
    expect(scoreDay(day("2026-07-07"), beach, 3).confidence).toBe("medium");
    expect(scoreDay(day("2026-07-09"), beach, 5).confidence).toBe("low");
  });
  it("UV advice follows the EPA bands and never claims safety", () => {
    expect(uvAdvice(1.4)).toBe("UV 1 – low. Minimal protection needed.");
    expect(uvAdvice(3.65)).toMatch(/^UV 4 – protection needed/);
    expect(uvAdvice(10.2)).toMatch(/^UV 10 – very high/);
    for (const s of [uvAdvice(1), uvAdvice(9)]) expect(s).not.toMatch(/safe to swim/i);
  });
  it("window is clipped to sunrise/sunset", () => {
    const d = day("2026-12-21"); d.sunset = "2026-12-21T16:30";
    const r = scoreDay(d, beach, 0);
    expect(r.hours.at(-1)!.time).toBe("2026-12-21T16:00");
  });
});
