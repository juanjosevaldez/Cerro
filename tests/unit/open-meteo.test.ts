// The client against the REAL responses recorded 2026-12-01 (knowledge/open-meteo-integration/examples/fixtures).
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  asList, checkMarine, checkWeather, forecastUrl, loadForecast, marineUrl, OpenMeteoError, toDays,
  type OMLocation,
} from "../../src/api/open-meteo.ts";
import { scoreDay } from "../../src/scoring/score.ts";
import beaches from "../../src/data/beaches.json";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`../../knowledge/open-meteo-integration/examples/fixtures/${n}`, import.meta.url), "utf8"));

const noWait = async () => {};
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
};
const ok = (body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers });
const err = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const isMarine = (u: string) => u.includes("marine-api");
const twelve = beaches as { lat: number; lon: number }[];
const weatherTwo = fx("forecast-2-beaches.json") as OMLocation[];
const marineOne = fx("marine-south-beach.json") as OMLocation;

/** A fetch whose weather and marine answers come from functions of the call number. */
function fakeFetch(weather: (call: number) => Response | "network", marine: (call: number) => Response | "network" = () => ok(marineOne)) {
  const calls: string[] = [];
  const fetchImpl = (async (u: string) => {
    calls.push(String(u));
    const count = calls.filter((c) => c === String(u)).length;
    const r = isMarine(String(u)) ? marine(count) : weather(count);
    if (r === "network") throw new TypeError("Failed to fetch");
    return r;
  }) as unknown as typeof fetch;
  return { fetchImpl, calls, weatherCalls: () => calls.filter((c) => !isMarine(c)).length, marineCalls: () => calls.filter(isMarine).length };
}

/** Twelve beaches: item i carries location_id i (none on the first), as the API does. */
const weatherList = (): OMLocation[] => Array.from({ length: 12 }, (_, i) => {
  const { location_id: _id, ...rest } = structuredClone(weatherTwo[i % 2]!);
  return i === 0 ? rest : { ...rest, location_id: i };
});
const goodWeather = () => ok(weatherList());
const goodMarine = () => ok(Array.from({ length: 12 }, () => marineOne));

describe("URLs", () => {
  it("one request per API for all beaches, Florida time zone, imperial units, sea cells", () => {
    const f = new URL(forecastUrl(beaches));
    expect(f.origin + f.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(f.searchParams.get("latitude")!.split(",")).toHaveLength(12);
    expect(f.searchParams.get("latitude")!.split(",")[0]).toBe(String(beaches[0]!.lat));
    expect(f.searchParams.get("timezone")).toBe("America/New_York");
    expect(f.searchParams.get("wind_speed_unit")).toBe("mph");
    expect(f.searchParams.get("precipitation_unit")).toBe("inch");
    const m = new URL(marineUrl(beaches));
    expect(m.searchParams.get("cell_selection")).toBe("sea");
    expect(m.searchParams.get("length_unit")).toBe("imperial");
    expect(m.searchParams.get("forecast_days")).toBe("7");
    expect(() => marineUrl(beaches, 9)).toThrow(RangeError);
    expect(() => marineUrl(beaches, 8)).not.toThrow();
    expect(() => forecastUrl(beaches, 17)).toThrow(RangeError);
  });
});

describe("parsing real responses", () => {
  const weather = asList(fx("forecast-2-beaches.json"));
  const marine = asList(fx("marine-south-beach.json"));
  it("multi-location list and single object", () => {
    expect(weather).toHaveLength(2); expect(marine).toHaveLength(1);
    expect(() => checkWeather(weather, 2)).not.toThrow();
    expect(() => checkMarine(marine, 1)).not.toThrow();
  });
  it("400 error body becomes an error, kind client, not retried", () => {
    expect(() => asList(fx("error-forecast-days.json"))).toThrow(/Forecast days is invalid/);
  });
  it("joins weather and marine by local time; SST °C is converted to °F", () => {
    const days = toDays(weather[0]!, marine[0]!);
    expect(days.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(days[0]!.hours).toHaveLength(24);
    const noon = days[0]!.hours.find((h) => h.time.endsWith("T12:00"))!;
    expect(noon.waveFt).toBeCloseTo(0.787, 3);
    expect(noon.sstF!).toBeGreaterThan(70); expect(noon.sstF!).toBeLessThan(90);   // °F, not °C
    expect(noon.sstF).toBe(78.3);
    expect(days[1]!.hours[0]!.waveFt).toBeUndefined();                              // beyond the recorded marine day
    expect(days[0]!.sunrise).toBe("2026-12-01T06:50");
  });
  it("the real South Beach day scores as the analyst's current model gives it (good, 80, 9 am–12 pm)", () => {
    const r = scoreDay(toDays(weather[0]!, marine[0]!)[0]!, beaches[0]!, 0);
    expect(r.verdict).toBe("good"); expect(r.score).toBe(80);
    expect(r.reasons).toEqual(["Mostly cloudy, less sun"]);
    expect(r.bestWindow).toEqual({ start: "09:00", end: "12:00" });
    expect(r.uvAdvice).toMatch(/^UV 4 – protection needed/);
  });
  it("SST unit is respected: °F passes through, unknown unit gives no SST", () => {
    const f = structuredClone(marineOne);
    f.hourly_units!.sea_surface_temperature = "°F";
    f.hourly!.sea_surface_temperature = f.hourly!.sea_surface_temperature!.map(() => 78.3);
    expect(toDays(weather[0]!, f)[0]!.hours[12]!.sstF).toBe(78.3);
    const u = structuredClone(marineOne);
    delete u.hourly_units!.sea_surface_temperature;
    expect(toDays(weather[0]!, u)[0]!.hours[12]!.sstF).toBeUndefined();
  });
  it("groups hours by the local date string, whatever the device zone", () => {
    const prev = process.env.TZ;
    try {
      process.env.TZ = "Asia/Tokyo";
      const days = toDays(weather[0]!, marine[0]!);
      expect(days.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-02"]);
      expect(days[0]!.hours[0]!.time).toBe("2026-12-01T00:00");
      expect(days[0]!.hours).toHaveLength(24);
    } finally {
      if (prev === undefined) delete process.env.TZ; else process.env.TZ = prev;
    }
  });
  it("a spring-forward day with 23 local hours still groups under its date", () => {
    const times = Array.from({ length: 24 }, (_, h) => `2026-03-08T${String(h).padStart(2, "0")}:00`).filter((t) => !t.endsWith("T02:00"));
    const arr = (v: number) => times.map(() => v);
    const loc: OMLocation = {
      timezone: "America/New_York",
      hourly_units: { temperature_2m: "°F", apparent_temperature: "°F", wind_speed_10m: "mp/h", wind_gusts_10m: "mp/h", precipitation: "inch" },
      hourly: {
        time: times, temperature_2m: arr(70), apparent_temperature: arr(70), precipitation_probability: arr(0),
        precipitation: arr(0), weather_code: arr(0), cloud_cover: arr(0), wind_speed_10m: arr(5), wind_gusts_10m: arr(5),
        wind_direction_10m: arr(90), uv_index: arr(1), is_day: arr(1),
      },
    };
    expect(() => checkWeather([loc], 1)).not.toThrow();
    const days = toDays(loc, undefined);
    expect(days.map((d) => d.date)).toEqual(["2026-03-08"]);
    expect(days[0]!.hours).toHaveLength(23);
  });
});

describe("response validation", () => {
  it("wind unit 'mp/h' and 'mph' are accepted; 'km/h' is rejected", () => {
    const a = structuredClone(weatherTwo[0]!);
    a.hourly_units!.wind_speed_10m = "mph";
    expect(() => checkWeather([a], 1)).not.toThrow();
    a.hourly_units!.wind_speed_10m = "km/h";
    expect(() => checkWeather([a], 1)).toThrow(/wind_speed_10m/);
  });
  it("an array shorter than hourly.time is an error, not zeros", () => {
    const a = structuredClone(weatherTwo[0]!);
    a.hourly!.temperature_2m = a.hourly!.temperature_2m!.slice(0, 40);
    expect(() => checkWeather([a], 1)).toThrow(/temperature_2m/);
  });
  it("a Celsius temperature answer is rejected", () => {
    const a = structuredClone(weatherTwo[0]!);
    a.hourly_units!.temperature_2m = "°C";
    expect(() => checkWeather([a], 1)).toThrow(/temperature_2m/);
  });
  it("the wrong number of locations is rejected", () => {
    expect(() => checkWeather([weatherTwo[0]!], 12)).toThrow(/expected 12 locations, got 1/);
  });
  it("a location_id that does not match the position is rejected", () => {
    const swapped = [structuredClone(weatherTwo[1]!), structuredClone(weatherTwo[0]!)];
    expect(() => checkWeather(swapped, 2)).toThrow(/location_id 1 at position 0/);
  });
  it("marine wave height must be in feet", () => {
    const m = structuredClone(marineOne);
    m.hourly_units!.wave_height = "m";
    expect(() => checkMarine([m], 1)).toThrow(/wave_height/);
  });
});

describe("loadForecast: caching", () => {
  it("uses the cache for 30 minutes, then refetches; offline falls back to stale cache", async () => {
    const storage = memory();
    const f = fakeFetch(() => goodWeather(), () => goodMarine());
    const a = await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 0 });
    expect(a.stale).toBe(false); expect(f.calls.length).toBe(2);
    expect(a.bundle.marineFetchedAt).toBe(0);
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 29 * 60_000 });
    expect(f.calls.length).toBe(2);
    const offline = fakeFetch(() => "network", () => "network");
    const c = await loadForecast(beaches, { fetchImpl: offline.fetchImpl, storage, now: 31 * 60_000, sleep: noWait });
    expect(c.stale).toBe(true); expect(c.bundle.fetchedAt).toBe(0);
    expect(c.bundle.marine).not.toBeNull();
  });
  it("exactly 30 minutes old is stale for the TTL, so it refetches", async () => {
    const storage = memory();
    const f = fakeFetch(() => goodWeather(), () => goodMarine());
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 0 });
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 30 * 60_000 });
    expect(f.weatherCalls()).toBe(2);
  });
  it("a cached time in the future (clock moved back) is not trusted", async () => {
    const storage = memory();
    const f = fakeFetch(() => goodWeather(), () => goodMarine());
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 10 * 60_000 });
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 0 });
    expect(f.weatherCalls()).toBe(2);
  });
  it("force bypasses a fresh cache", async () => {
    const storage = memory();
    const f = fakeFetch(() => goodWeather(), () => goodMarine());
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 0 });
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 1000, force: true });
    expect(f.weatherCalls()).toBe(2);
  });
  it("the cache key is the request URL: a different beach list does not reuse the cache", async () => {
    const storage = memory();
    const f = fakeFetch(() => goodWeather(), () => goodMarine());
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 0 });
    const moved = twelve.map((b) => ({ ...b, lat: b.lat + 0.001 }));
    await loadForecast(moved, { fetchImpl: f.fetchImpl, storage, now: 1000 });
    expect(f.weatherCalls()).toBe(2);
  });
  it("a bad cached body is ignored rather than served", async () => {
    const storage = memory();
    storage.setItem("beachday.om.v2:" + (await import("../../src/api/open-meteo.ts")).forecastUrl(beaches), JSON.stringify({ at: 0, body: { error: true, reason: "old" } }));
    const f = fakeFetch(() => goodWeather(), () => goodMarine());
    const r = await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 1000 });
    expect(r.stale).toBe(false); expect(f.weatherCalls()).toBe(1);
  });
});

describe("loadForecast: retry and errors", () => {
  it("retries once after a 5xx and succeeds, with a 1-2 s jittered delay", async () => {
    const sleeps: number[] = [];
    const f = fakeFetch((c) => (c === 1 ? err(503, {}) : goodWeather()), () => goodMarine());
    const r = await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 0, sleep: async (ms) => { sleeps.push(ms); }, random: () => 0.5 });
    expect(r.stale).toBe(false);
    expect(f.weatherCalls()).toBe(2);
    expect(sleeps).toEqual([1500]);
  });
  it("jitter stays within 1000-2000 ms", async () => {
    const sleeps: number[] = [];
    const f = fakeFetch((c) => (c === 1 ? "network" : goodWeather()), () => goodMarine());
    for (const r of [0, 0.999]) {
      sleeps.length = 0;
      f.calls.length = 0;
      await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 0, sleep: async (ms) => { sleeps.push(ms); }, random: () => r });
      expect(sleeps[0]).toBeGreaterThanOrEqual(1000);
      expect(sleeps[0]).toBeLessThan(2000);
    }
  });
  it("retries once after a network error and succeeds", async () => {
    const f = fakeFetch((c) => (c === 1 ? "network" : goodWeather()), () => goodMarine());
    await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 0, sleep: noWait });
    expect(f.weatherCalls()).toBe(2);
  });
  it("gives up after exactly two attempts on repeated 5xx", async () => {
    const f = fakeFetch(() => err(503, {}), () => goodMarine());
    await expect(loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 0, sleep: noWait })).rejects.toThrow(/503/);
    expect(f.weatherCalls()).toBe(2);
  });
  it("a 400 is not retried and the reason is surfaced", async () => {
    const f = fakeFetch(() => err(400, { error: true, reason: "Forecast days is invalid. Allowed range 0 to 16. Given 20." }));
    const e = await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 0, sleep: noWait }).catch((x) => x);
    expect(e).toBeInstanceOf(OpenMeteoError);
    expect((e as OpenMeteoError).kind).toBe("client");
    expect((e as Error).message).toMatch(/Allowed range 0 to 16/);
    expect(f.weatherCalls()).toBe(1);
  });
  it("a 400 with a cache present is an error, not a stale answer", async () => {
    const storage = memory();
    const good = fakeFetch(() => goodWeather(), () => goodMarine());
    await loadForecast(beaches, { fetchImpl: good.fetchImpl, storage, now: 0 });
    const bad = fakeFetch(() => err(400, { error: true, reason: "bad" }));
    await expect(loadForecast(beaches, { fetchImpl: bad.fetchImpl, storage, now: 31 * 60_000, sleep: noWait })).rejects.toThrow(/400/);
    expect(bad.weatherCalls()).toBe(1);
  });
  it("a 429 is not retried; with a cache it is served as stale", async () => {
    const storage = memory();
    const good = fakeFetch(() => goodWeather(), () => goodMarine());
    await loadForecast(beaches, { fetchImpl: good.fetchImpl, storage, now: 0 });
    const limited = fakeFetch(() => err(429, {}));
    const r = await loadForecast(beaches, { fetchImpl: limited.fetchImpl, storage, now: 31 * 60_000, sleep: noWait });
    expect(r.stale).toBe(true); expect(limited.weatherCalls()).toBe(1);
  });
  it("each request is aborted after 8 s; the retry then fails the load", async () => {
    vi.useFakeTimers();
    try {
      let aborts = 0;
      const hang = ((_u: string, init?: RequestInit) => new Promise<Response>((_, rej) => {
        init?.signal?.addEventListener("abort", () => { aborts++; rej(new DOMException("aborted", "AbortError")); });
      })) as unknown as typeof fetch;
      let settled: unknown = null;
      const p = loadForecast(beaches, { fetchImpl: hang, storage: memory(), now: 0, sleep: noWait }).catch((e) => { settled = e; });
      await vi.advanceTimersByTimeAsync(7_999);
      expect(aborts).toBe(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(aborts).toBeGreaterThanOrEqual(1);
      await vi.runAllTimersAsync();
      await p;
      expect(settled).toBeInstanceOf(OpenMeteoError);
      expect((settled as OpenMeteoError).kind).toBe("network");
    } finally { vi.useRealTimers(); }
  });
  it("a weather failure without cache throws; marine failure never does", async () => {
    const noMarine = fakeFetch(() => goodWeather(), () => err(500, {}));
    const r = await loadForecast(beaches, { fetchImpl: noMarine.fetchImpl, storage: memory(), now: 0, sleep: noWait });
    expect(r.bundle.marine).toBeNull(); expect(r.bundle.marineFetchedAt).toBeNull();
    expect(noMarine.marineCalls()).toBe(2);
    const down = fakeFetch(() => err(400, { error: true, reason: "x" }));
    await expect(loadForecast(beaches, { fetchImpl: down.fetchImpl, storage: memory(), now: 0, sleep: noWait })).rejects.toThrow(/400/);
  });
  it("forecast still loads when marine has a shape mismatch: waves unavailable, weather scored", async () => {
    const bad = structuredClone(marineOne);
    bad.hourly!.wave_height = [1, 2];
    const f = fakeFetch(() => goodWeather(), () => ok(Array.from({ length: 12 }, () => bad)));
    const r = await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 0, sleep: noWait });
    expect(r.bundle.marine).toBeNull();
    const days = toDays(r.bundle.weather[0]!, undefined);
    expect(days[0]!.hours).toHaveLength(24);
    expect(days[0]!.hours[0]!.waveFt).toBeUndefined();
  });
  it("a weather body with the wrong number of locations fails the load", async () => {
    const f = fakeFetch(() => ok([weatherTwo[0]!]));
    await expect(loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 0, sleep: noWait })).rejects.toThrow(/expected 12 locations/);
  });
});

describe("loadForecast: service worker stale responses", () => {
  it("x-bd-stale: 1 is served as stale, dated from x-bd-cached-at", async () => {
    const storage = memory();
    const f = fakeFetch(
      () => ok(weatherList(), { "x-bd-stale": "1", "x-bd-cached-at": "5000" }),
      () => ok(Array.from({ length: 12 }, () => marineOne), { "x-bd-stale": "1", "x-bd-cached-at": "5000" }),
    );
    const r = await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage, now: 60 * 60_000 });
    expect(r.stale).toBe(true);
    expect(r.bundle.fetchedAt).toBe(5000);
    expect(r.bundle.marineFetchedAt).toBe(5000);
    expect(r.bundle.weather).toHaveLength(12);
  });
  it("x-bd-stale without a valid cached-at time is rejected", async () => {
    const f = fakeFetch(() => ok(weatherList(), { "x-bd-stale": "1" }), () => goodMarine());
    await expect(loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 0, sleep: noWait })).rejects.toThrow(/x-bd-cached-at/);
  });
  it("a response without x-bd-stale is fresh", async () => {
    const f = fakeFetch(() => goodWeather(), () => goodMarine());
    const r = await loadForecast(beaches, { fetchImpl: f.fetchImpl, storage: memory(), now: 7 });
    expect(r.stale).toBe(false); expect(r.bundle.fetchedAt).toBe(7);
  });
});

describe("fail fast", () => {
  it("a weather failure doesn't wait for a slow marine request", async () => {
    const never = new Promise<Response>(() => {});
    const f = (async (u: string) => (String(u).includes("marine") ? never : new Response("{}", { status: 503 }))) as typeof fetch;
    const t0 = Date.now();
    await expect(loadForecast([{ lat: 1, lon: 1 }], { fetchImpl: f, storage: memory(), now: 0, sleep: noWait })).rejects.toThrow(/503/);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});
