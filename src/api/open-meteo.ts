// Open-Meteo Forecast + Marine client (browser). One request per API for all beaches,
// refreshed at most every 30 minutes; falls back to the last good response when offline.
// Knowledge: knowledge/open-meteo-integration/docs/*.md (units, multi-location, errors, caching).
import type { Beach, DayIn, HourIn } from "../scoring/types.ts";

export const FORECAST = "https://api.open-meteo.com/v1/forecast";
export const MARINE = "https://marine-api.open-meteo.com/v1/marine";
export const FORECAST_DAYS = 7;
export const CACHE_TTL_MS = 30 * 60 * 1000;
export const REQUEST_TIMEOUT_MS = 8000;
export const RETRY_DELAY_MIN_MS = 1000;
export const RETRY_DELAY_MAX_MS = 2000;
export const TIMEZONE = "America/New_York";

const HOURLY_WEATHER = ["temperature_2m", "apparent_temperature", "precipitation_probability", "precipitation",
  "weather_code", "cloud_cover", "wind_speed_10m", "wind_gusts_10m", "wind_direction_10m", "uv_index", "is_day"];
const DAILY_WEATHER = ["sunrise", "sunset", "uv_index_max"];
const HOURLY_MARINE = ["wave_height", "wave_period", "sea_surface_temperature"];

// Units we asked for. A different unit string means the request or the API changed: treat as an error.
// Open-Meteo writes wind speed as "mp/h" (not "mph"); both are accepted.
const EXPECTED_WEATHER_UNITS: Record<string, string[]> = {
  temperature_2m: ["°F"], apparent_temperature: ["°F"], precipitation: ["inch"],
  wind_speed_10m: ["mp/h", "mph"], wind_gusts_10m: ["mp/h", "mph"],
};

function url(base: string, params: Record<string, string>): string {
  const sorted = Object.keys(params).sort().map((k) => [k, params[k]] as [string, string]);
  return `${base}?${new URLSearchParams(sorted).toString()}`;
}

export function forecastUrl(beaches: Pick<Beach, "lat" | "lon">[], days = FORECAST_DAYS): string {
  if (!Number.isInteger(days) || days < 1 || days > 16) throw new RangeError("forecast_days must be 1-16");
  return url(FORECAST, {
    latitude: beaches.map((b) => b.lat).join(","),
    longitude: beaches.map((b) => b.lon).join(","),
    hourly: HOURLY_WEATHER.join(","),
    daily: DAILY_WEATHER.join(","),
    timezone: TIMEZONE,
    forecast_days: String(days),
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    precipitation_unit: "inch",
  });
}

export function marineUrl(beaches: Pick<Beach, "lat" | "lon">[], days = FORECAST_DAYS): string {
  if (!Number.isInteger(days) || days < 1 || days > 8) throw new RangeError("marine forecast_days must be 1-8");
  return url(MARINE, {
    latitude: beaches.map((b) => b.lat).join(","),
    longitude: beaches.map((b) => b.lon).join(","),
    hourly: HOURLY_MARINE.join(","),
    daily: "wave_height_max",
    timezone: TIMEZONE,
    forecast_days: String(days),
    length_unit: "imperial",
    cell_selection: "sea",
  });
}

type Series = Record<string, (number | string | null)[]>;
export type OMLocation = {
  latitude?: number; longitude?: number; timezone?: string; location_id?: number;
  hourly?: Series & { time: string[] }; hourly_units?: Record<string, string>;
  daily?: Series & { time: string[] }; daily_units?: Record<string, string>;
};

export type OpenMeteoErrorKind = "network" | "server" | "rate" | "client" | "shape";

/** kind: network/server are retried once; rate/client are not; shape means the response did not match our request. */
export class OpenMeteoError extends Error {
  kind: OpenMeteoErrorKind;
  status: number | undefined;
  constructor(message: string, kind: OpenMeteoErrorKind, status?: number) {
    super(message);
    this.name = "OpenMeteoError";
    this.kind = kind;
    this.status = status;
  }
}

const shape = (msg: string) => new OpenMeteoError(`Open-Meteo response mismatch: ${msg}`, "shape");

/** Multi-location answers are a list in request order; a single location is a bare object. */
export function asList(body: unknown): OMLocation[] {
  if (Array.isArray(body)) return body as OMLocation[];
  if (body && typeof body === "object") {
    const o = body as { error?: unknown; reason?: unknown };
    if (o.error === true) throw new OpenMeteoError(`Open-Meteo error: ${String(o.reason ?? "unknown")}`, "client", 400);
    return [body as OMLocation];
  }
  throw shape("body is neither a list nor an object");
}

function checkLength(name: string, arr: unknown, n: number): void {
  if (!Array.isArray(arr) || arr.length !== n) throw shape(`${name} has ${Array.isArray(arr) ? arr.length : "no"} values, expected ${n}`);
}

function checkDaily(d: NonNullable<OMLocation["daily"]>): void {
  if (!Array.isArray(d.time)) throw shape("daily.time missing");
  for (const [k, arr] of Object.entries(d)) if (k !== "time") checkLength(`daily.${k}`, arr, d.time.length);
}

function checkLocationHeader(loc: OMLocation, i: number): void {
  if (loc.location_id !== undefined && loc.location_id !== i) throw shape(`location_id ${loc.location_id} at position ${i}`);
  if (loc.timezone !== TIMEZONE) throw shape(`timezone ${String(loc.timezone)}`);
}

/**
 * Validates a weather answer for `beachCount` beaches: one item per beach in request order,
 * index-aligned arrays, and the units we asked for. Mismatches throw; they are never read as zeros.
 */
export function checkWeather(items: OMLocation[], beachCount: number): OMLocation[] {
  if (items.length !== beachCount) throw shape(`expected ${beachCount} locations, got ${items.length}`);
  items.forEach((loc, i) => {
    checkLocationHeader(loc, i);
    const h = loc.hourly;
    if (!h || !Array.isArray(h.time)) throw shape("hourly.time missing");
    for (const v of HOURLY_WEATHER) checkLength(`hourly.${v}`, h[v], h.time.length);
    for (const [v, ok] of Object.entries(EXPECTED_WEATHER_UNITS)) {
      const u = loc.hourly_units?.[v];
      if (u === undefined || !ok.includes(u)) throw shape(`hourly_units.${v} is ${u ?? "missing"}`);
    }
    if (loc.daily) checkDaily(loc.daily);
  });
  return items;
}

/** Validates a marine answer. Throws on mismatch; the caller treats marine as unavailable. */
export function checkMarine(items: OMLocation[], beachCount: number): OMLocation[] {
  if (items.length !== beachCount) throw shape(`marine: expected ${beachCount} locations, got ${items.length}`);
  items.forEach((loc, i) => {
    checkLocationHeader(loc, i);
    const h = loc.hourly;
    if (!h || !Array.isArray(h.time)) throw shape("marine hourly.time missing");
    for (const v of HOURLY_MARINE) checkLength(`marine hourly.${v}`, h[v], h.time.length);
    if (loc.hourly_units?.wave_height !== "ft") throw shape(`marine wave_height unit ${loc.hourly_units?.wave_height ?? "missing"}`);
    const sst = loc.hourly_units?.sea_surface_temperature;
    if (sst !== "°C" && sst !== "°F") throw shape(`marine sea_surface_temperature unit ${sst ?? "missing"}`);
    if (loc.daily) checkDaily(loc.daily);
  });
  return items;
}

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : NaN);
const cToF = (c: number) => (c * 9) / 5 + 32;

/** Join forecast and marine data for one beach into local days. Times are local strings; never parsed with Date. */
export function toDays(weather: OMLocation, marine: OMLocation | undefined): DayIn[] {
  const h = weather.hourly;
  if (!h?.time?.length) return [];
  const mh = marine?.hourly;
  // SST unit is read from the response. Unknown unit means SST is unavailable, not guessed.
  const sstUnit = marine?.hourly_units?.sea_surface_temperature ?? "";
  const marineAt = new Map<string, number>();
  mh?.time?.forEach((t, i) => marineAt.set(t, i));

  const byDate = new Map<string, HourIn[]>();
  h.time.forEach((t, i) => {
    const mi = marineAt.get(t);
    const wave = mi === undefined ? NaN : n(mh!.wave_height?.[mi]);
    const period = mi === undefined ? NaN : n(mh!.wave_period?.[mi]);
    const sstRaw = mi === undefined ? NaN : n(mh!.sea_surface_temperature?.[mi]);
    // The API returns SST in °C even with length_unit=imperial; convert it here.
    const sst = sstUnit === "°F" ? sstRaw : sstUnit === "°C" ? cToF(sstRaw) : NaN;
    const hour: HourIn = {
      time: t,
      airF: n(h.temperature_2m?.[i]), feelsF: n(h.apparent_temperature?.[i]),
      rainPct: n(h.precipitation_probability?.[i]), rainIn: n(h.precipitation?.[i]),
      code: n(h.weather_code?.[i]), cloudPct: n(h.cloud_cover?.[i]),
      windMph: n(h.wind_speed_10m?.[i]), gustMph: n(h.wind_gusts_10m?.[i]), windFromDeg: n(h.wind_direction_10m?.[i]),
      uv: n(h.uv_index?.[i]),
    };
    if (Number.isFinite(wave)) hour.waveFt = wave;
    if (Number.isFinite(period)) hour.wavePeriodS = period;
    if (Number.isFinite(sst)) hour.sstF = Math.round(sst * 10) / 10;
    const date = t.slice(0, 10);
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date)!.push(hour);
  });

  const d = weather.daily;
  return [...byDate.entries()].map(([date, hours]) => {
    const di = d?.time?.indexOf(date) ?? -1;
    return {
      date, hours,
      sunrise: di >= 0 ? String(d!.sunrise?.[di] ?? "") : "",
      sunset: di >= 0 ? String(d!.sunset?.[di] ?? "") : "",
      uvMax: di >= 0 ? n(d!.uv_index_max?.[di]) : NaN,
    };
  });
}

export type ForecastBundle = {
  /** Time of the weather data (device clock, or the SW's cached-at time). */
  fetchedAt: number;
  weather: OMLocation[];
  marine: OMLocation[] | null;
  marineFetchedAt: number | null;
};
export type LoadResult = { bundle: ForecastBundle; stale: boolean };
export type LoadOptions = {
  fetchImpl?: typeof fetch; storage?: Storage; now?: number; force?: boolean;
  sleep?: (ms: number) => Promise<void>; random?: () => number;
};

const CACHE_PREFIX = "beachday.om.v2:";
type Entry = { at: number; body: unknown };
type Ctx = {
  fetchImpl: typeof fetch; storage: Storage | undefined; now: number; force: boolean;
  sleep: (ms: number) => Promise<void>; random: () => number;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function readEntry(storage: Storage | undefined, u: string): Entry | null {
  try {
    const raw = storage?.getItem(CACHE_PREFIX + u);
    if (!raw) return null;
    const e = JSON.parse(raw) as Partial<Entry> | null;
    return e && typeof e.at === "number" && "body" in e ? (e as Entry) : null;
  } catch { return null; }
}

function writeEntry(storage: Storage | undefined, u: string, e: Entry): void {
  try { storage?.setItem(CACHE_PREFIX + u, JSON.stringify(e)); } catch { /* quota: forecasts are disposable */ }
}

const isFresh = (at: number, now: number) => at <= now && now - at < CACHE_TTL_MS;

function isFallbackError(err: unknown): boolean {
  return err instanceof OpenMeteoError && (err.kind === "network" || err.kind === "server" || err.kind === "rate");
}

/** One request with an 8 s timeout. Returns the parsed body and the response headers. */
async function attempt(fetchImpl: typeof fetch, u: string): Promise<{ body: unknown; headers: Headers }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    let res: Response;
    try { res = await fetchImpl(u, { signal: ctrl.signal }); }
    catch { throw new OpenMeteoError("Open-Meteo: network error or timeout", "network"); }
    let body: unknown = null;
    try { body = await res.json(); } catch { body = null; }
    if (res.status >= 500) throw new OpenMeteoError(`Open-Meteo HTTP ${res.status}`, "server", res.status);
    if (res.status === 429) throw new OpenMeteoError("Open-Meteo HTTP 429: rate limited", "rate", 429);
    if (!res.ok) {
      const reason = (body as { reason?: unknown } | null)?.reason;
      throw new OpenMeteoError(`Open-Meteo HTTP ${res.status}: ${String(reason ?? "")}`, "client", res.status);
    }
    if (body === null) throw new OpenMeteoError("Open-Meteo: response was not JSON", "network");
    return { body, headers: res.headers };
  } finally { clearTimeout(timer); }
}

/** Retries once after 1-2 s (jittered) on network or 5xx errors only. Never retries 4xx. */
async function getJson(ctx: Ctx, u: string): Promise<{ body: unknown; headers: Headers }> {
  try { return await attempt(ctx.fetchImpl, u); }
  catch (err) {
    if (!(err instanceof OpenMeteoError) || (err.kind !== "network" && err.kind !== "server")) throw err;
    await ctx.sleep(RETRY_DELAY_MIN_MS + ctx.random() * (RETRY_DELAY_MAX_MS - RETRY_DELAY_MIN_MS));
    return attempt(ctx.fetchImpl, u);
  }
}

type Resolved<T> = { value: T; at: number; stale: boolean };

/**
 * Serves one API: fresh cache (< 30 min old) without a request; otherwise a request, and on a
 * network/5xx/429 failure the last good cache marked stale. A response from the service worker
 * with `x-bd-stale: 1` is stale too, and its time comes from `x-bd-cached-at`.
 */
async function resolveApi<T>(ctx: Ctx, u: string, parse: (body: unknown) => T): Promise<Resolved<T>> {
  const cached = readEntry(ctx.storage, u);
  let usable: { value: T; at: number } | null = null;
  if (cached) {
    try { usable = { value: parse(cached.body), at: cached.at }; } catch { usable = null; }
  }
  if (!ctx.force && usable && isFresh(usable.at, ctx.now)) return { ...usable, stale: false };
  try {
    const { body, headers } = await getJson(ctx, u);
    const value = parse(body);
    if (headers.get("x-bd-stale") === "1") {
      const raw = headers.get("x-bd-cached-at");
      const at = raw === null || raw === "" ? NaN : Number(raw);
      if (!Number.isFinite(at)) throw shape("x-bd-stale without a valid x-bd-cached-at");
      writeEntry(ctx.storage, u, { at, body });
      return { value, at, stale: true };
    }
    writeEntry(ctx.storage, u, { at: ctx.now, body });
    return { value, at: ctx.now, stale: false };
  } catch (err) {
    if (usable && isFallbackError(err)) return { ...usable, stale: true };
    throw err;
  }
}

/**
 * Load forecasts for all beaches: one weather and one marine request, each cached per URL for 30 minutes.
 * A marine failure never fails the load (waves and water temperature become null).
 * A weather failure with no usable cache throws.
 */
export async function loadForecast(beaches: Pick<Beach, "lat" | "lon">[], opts: LoadOptions = {}): Promise<LoadResult> {
  const ctx: Ctx = {
    fetchImpl: opts.fetchImpl ?? fetch.bind(globalThis),
    storage: opts.storage ?? (typeof localStorage === "undefined" ? undefined : localStorage),
    now: opts.now ?? Date.now(),
    force: opts.force ?? false,
    sleep: opts.sleep ?? defaultSleep,
    random: opts.random ?? Math.random,
  };
  const count = beaches.length;
  // Both requests start together. A weather failure rejects at once without waiting for marine.
  const marineP = resolveApi(ctx, marineUrl(beaches), (b) => checkMarine(asList(b), count)).catch(() => null);
  const weather = await resolveApi(ctx, forecastUrl(beaches), (b) => checkWeather(asList(b), count));
  const marine = await marineP;
  return {
    bundle: {
      fetchedAt: weather.at,
      weather: weather.value,
      marine: marine?.value ?? null,
      marineFetchedAt: marine?.at ?? null,
    },
    stale: weather.stale || (marine?.stale ?? false),
  };
}
