// Open-Meteo Forecast + Marine client (browser). One request per API for all beaches,
// refreshed at most every 30 minutes; falls back to the last good response when offline.
// Knowledge: knowledge/open-meteo-integration/docs/*.md (units, multi-location, errors).
import type { Beach, DayIn, HourIn } from "../scoring/types.ts";

export const FORECAST = "https://api.open-meteo.com/v1/forecast";
export const MARINE = "https://marine-api.open-meteo.com/v1/marine";
export const FORECAST_DAYS = 7;
export const CACHE_TTL_MS = 30 * 60 * 1000;

const HOURLY_WEATHER = ["temperature_2m", "apparent_temperature", "precipitation_probability", "precipitation",
  "weather_code", "cloud_cover", "wind_speed_10m", "wind_gusts_10m", "wind_direction_10m", "uv_index", "is_day"];
const DAILY_WEATHER = ["sunrise", "sunset", "uv_index_max"];
const HOURLY_MARINE = ["wave_height", "wave_period", "sea_surface_temperature"];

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
    timezone: "America/New_York",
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
    timezone: "America/New_York",
    forecast_days: String(days),
    length_unit: "imperial",
    cell_selection: "sea",
  });
}

type Series = Record<string, (number | string | null)[]>;
export type OMLocation = { hourly?: Series & { time: string[] }; hourly_units?: Record<string, string>;
  daily?: Series & { time: string[] }; daily_units?: Record<string, string> };

/** Multi-location answers are a list in request order; a single location is a bare object. */
export function asList(body: unknown): OMLocation[] {
  if (Array.isArray(body)) return body as OMLocation[];
  if (body && typeof body === "object") {
    const o = body as { error?: boolean; reason?: string };
    if (o.error) throw new Error(`Open-Meteo error: ${o.reason ?? "unknown"}`);
    return [body as OMLocation];
  }
  throw new Error("Open-Meteo: unexpected response");
}

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : NaN);
const cToF = (c: number) => (c * 9) / 5 + 32;

/** Join forecast and marine data for one beach into local days. Times are local strings; never parsed with Date. */
export function toDays(weather: OMLocation, marine: OMLocation | undefined): DayIn[] {
  const h = weather.hourly;
  if (!h?.time?.length) return [];
  const mh = marine?.hourly;
  const sstUnit = marine?.hourly_units?.sea_surface_temperature ?? "°C";
  const marineAt = new Map<string, number>();
  mh?.time?.forEach((t, i) => marineAt.set(t, i));

  const byDate = new Map<string, HourIn[]>();
  h.time.forEach((t, i) => {
    const mi = marineAt.get(t);
    const wave = mi === undefined ? NaN : n(mh!.wave_height?.[mi]);
    const period = mi === undefined ? NaN : n(mh!.wave_period?.[mi]);
    const sstRaw = mi === undefined ? NaN : n(mh!.sea_surface_temperature?.[mi]);
    const sst = sstUnit.includes("F") ? sstRaw : cToF(sstRaw);   // the API returns °C even with length_unit=imperial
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

export type ForecastBundle = { fetchedAt: number; weather: OMLocation[]; marine: OMLocation[] | null };
export type LoadResult = { bundle: ForecastBundle; stale: boolean };

const CACHE_KEY = "beachday.forecast.v1";

function readCache(storage: Storage | undefined): ForecastBundle | null {
  try {
    const raw = storage?.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as ForecastBundle) : null;
  } catch { return null; }
}

async function getJson(fetchImpl: typeof fetch, u: string): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetchImpl(u, { signal: ctrl.signal });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}: ${(body as { reason?: string } | null)?.reason ?? ""}`);
    return body;
  } finally { clearTimeout(timer); }
}

/**
 * Load forecasts for all beaches. Uses the cached bundle when it is younger than 30 minutes.
 * Marine failures are tolerated (scores re-normalise without waves); weather failures fall back to cache.
 */
export async function loadForecast(beaches: Beach[], opts: { fetchImpl?: typeof fetch; storage?: Storage; now?: number; force?: boolean } = {}): Promise<LoadResult> {
  const fetchImpl = opts.fetchImpl ?? fetch.bind(globalThis);
  const storage = opts.storage ?? (typeof localStorage === "undefined" ? undefined : localStorage);
  const now = opts.now ?? Date.now();
  const cached = readCache(storage);
  if (!opts.force && cached && now - cached.fetchedAt < CACHE_TTL_MS && cached.weather.length === beaches.length) {
    return { bundle: cached, stale: false };
  }
  try {
    // Both requests run in parallel, but a weather failure shows the error (or the cache) at once
    // instead of waiting for the marine request to finish.
    const marineP = getJson(fetchImpl, marineUrl(beaches)).then(asList).catch(() => null);
    const weather = asList(await getJson(fetchImpl, forecastUrl(beaches)));
    const marine: OMLocation[] | null = await marineP;
    const bundle: ForecastBundle = { fetchedAt: now, weather, marine };
    try { storage?.setItem(CACHE_KEY, JSON.stringify(bundle)); } catch { /* quota: forecasts are disposable */ }
    return { bundle, stale: false };
  } catch (err) {
    if (cached) return { bundle: cached, stale: true };
    throw err;
  }
}
