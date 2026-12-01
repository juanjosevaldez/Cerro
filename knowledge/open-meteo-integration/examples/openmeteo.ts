// Shared helpers for the Open-Meteo examples. Plain TypeScript; Node 22 runs it directly.
export type Beach = { id: string; lat: number; lon: number };

export const FORECAST = "https://api.open-meteo.com/v1/forecast";
export const MARINE = "https://marine-api.open-meteo.com/v1/marine";

const HOURLY_WEATHER = ["temperature_2m", "apparent_temperature", "precipitation_probability", "precipitation",
  "weather_code", "cloud_cover", "wind_speed_10m", "wind_gusts_10m", "wind_direction_10m", "uv_index", "is_day"];
const DAILY_WEATHER = ["sunrise", "sunset", "uv_index_max"];
const HOURLY_MARINE = ["wave_height", "wave_period", "swell_wave_height", "swell_wave_period", "wind_wave_height",
  "sea_surface_temperature"];

function url(base: string, params: Record<string, string>): string {
  // Sorted keys give a stable cache key for the same request.
  const sorted = Object.keys(params).sort().map((k) => [k, params[k]] as [string, string]);
  return `${base}?${new URLSearchParams(sorted).toString()}`;
}

export function forecastUrl(beaches: Beach[], days = 7): string {
  if (!Number.isInteger(days) || days < 0 || days > 16) throw new RangeError("forecast_days must be 0-16");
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

export function marineUrl(beaches: Beach[], days = 7): string {
  if (!Number.isInteger(days) || days < 0 || days > 8) throw new RangeError("marine forecast_days must be 0-8");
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
