// The client against the REAL responses recorded 2026-12-01 (knowledge/open-meteo-integration/examples/fixtures).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { asList, forecastUrl, loadForecast, marineUrl, toDays } from "../../src/api/open-meteo.ts";
import { scoreDay } from "../../src/scoring/score.ts";
import beaches from "../../src/data/beaches.json";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`../../knowledge/open-meteo-integration/examples/fixtures/${n}`, import.meta.url), "utf8"));

describe("URLs", () => {
  it("one request per API for all beaches, Florida time zone, imperial units, sea cells", () => {
    const f = new URL(forecastUrl(beaches));
    expect(f.origin + f.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(f.searchParams.get("latitude")!.split(",")).toHaveLength(12);
    expect(f.searchParams.get("timezone")).toBe("America/New_York");
    expect(f.searchParams.get("wind_speed_unit")).toBe("mph");
    const m = new URL(marineUrl(beaches));
    expect(m.searchParams.get("cell_selection")).toBe("sea");
    expect(m.searchParams.get("length_unit")).toBe("imperial");
    expect(() => marineUrl(beaches, 9)).toThrow(RangeError);
  });
});

describe("parsing real responses", () => {
  const weather = asList(fx("forecast-2-beaches.json"));
  const marine = asList(fx("marine-south-beach.json"));
  it("multi-location list and single object", () => {
    expect(weather).toHaveLength(2); expect(marine).toHaveLength(1);
  });
  it("400 error body becomes an error", () => {
    expect(() => asList(fx("error-forecast-days.json"))).toThrow(/Forecast days is invalid/);
  });
  it("joins weather and marine by local time; SST °C is converted to °F", () => {
    const days = toDays(weather[0], marine[0]);
    expect(days.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(days[0].hours).toHaveLength(24);
    const noon = days[0].hours.find((h) => h.time.endsWith("T12:00"))!;
    expect(noon.waveFt).toBeCloseTo(0.787, 3);
    expect(noon.sstF!).toBeGreaterThan(70); expect(noon.sstF!).toBeLessThan(90);   // °F, not °C
    expect(days[1].hours[0].waveFt).toBeUndefined();                              // beyond the recorded marine day
    expect(days[0].sunrise).toBe("2026-12-01T06:50");
  });
  it("the real South Beach day scores like the analyst's example (92, great, 9 am–12 pm)", () => {
    const r = scoreDay(toDays(weather[0], marine[0])[0], beaches[0], 0);
    expect(r.verdict).toBe("great"); expect(r.score).toBe(92);
    expect(r.bestWindow).toEqual({ start: "09:00", end: "12:00" });
    expect(r.uvAdvice).toMatch(/^UV 4 – protection needed/);
  });
});

describe("loadForecast", () => {
  const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage; };
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const list = (n: number, item: unknown) => Array.from({ length: n }, () => item);
  it("uses the cache for 30 minutes, then refetches; offline falls back to stale cache", async () => {
    const storage = memory(); let calls = 0;
    const w = fx("forecast-2-beaches.json")[0], m = fx("marine-south-beach.json");
    const fetchOk = (async (u: string) => { calls++; return ok(list(12, String(u).includes("marine") ? m : w)); }) as typeof fetch;
    const a = await loadForecast(beaches, { fetchImpl: fetchOk, storage, now: 0 });
    expect(a.stale).toBe(false); expect(calls).toBe(2);
    await loadForecast(beaches, { fetchImpl: fetchOk, storage, now: 29 * 60_000 }); expect(calls).toBe(2);
    const offline = (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch;
    const c = await loadForecast(beaches, { fetchImpl: offline, storage, now: 31 * 60_000 });
    expect(c.stale).toBe(true); expect(c.bundle.fetchedAt).toBe(0);
  });
  it("marine failure is tolerated; weather failure without cache throws", async () => {
    const w = fx("forecast-2-beaches.json")[0];
    const noMarine = (async (u: string) => (String(u).includes("marine") ? new Response("{}", { status: 500 }) : ok(list(12, w)))) as typeof fetch;
    const r = await loadForecast(beaches, { fetchImpl: noMarine, storage: memory(), now: 0 });
    expect(r.bundle.marine).toBeNull();
    const down = (async () => new Response(JSON.stringify({ error: true, reason: "x" }), { status: 400 })) as typeof fetch;
    await expect(loadForecast(beaches, { fetchImpl: down, storage: memory(), now: 0 })).rejects.toThrow(/400/);
  });
});

describe("fail fast", () => {
  it("a weather failure doesn't wait for a slow marine request", async () => {
    const never = new Promise<Response>(() => {});
    const f = (async (u: string) => (String(u).includes("marine") ? never : new Response("{}", { status: 503 }))) as typeof fetch;
    const t0 = Date.now();
    await expect(loadForecast([{ id: "a", name: "A", lat: 1, lon: 1, facesDeg: 90 }], { fetchImpl: f, storage: undefined, now: 0 })).rejects.toThrow(/503/);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});
