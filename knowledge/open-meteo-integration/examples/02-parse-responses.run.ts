// Example 2: parse REAL recorded responses (fixtures/) into per-beach, per-local-day hours.
// Shows: list response for several locations, index alignment, unit checks, SST °C -> °F, error bodies.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

type Hour = { time: string; tempF: number; feelsF: number; rainPct: number; code: number; windMph: number; gustMph: number; uv: number; isDay: boolean };

function load(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
}

function asList(body: unknown): any[] {
  if (body && typeof body === "object" && (body as any).error === true) {
    throw new Error(`Open-Meteo error: ${(body as any).reason}`);    // HTTP 400 body shape
  }
  return Array.isArray(body) ? body : [body];                        // several locations -> list
}

function parseForecast(item: any): Map<string, Hour[]> {
  const h = item.hourly;
  const n = h.time.length;
  for (const [k, v] of Object.entries(h)) {
    if ((v as unknown[]).length !== n) throw new Error(`hourly.${k} length ${(v as unknown[]).length} != ${n}`);
  }
  // Units must be what we asked for; note the API writes "mp/h".
  assert.equal(item.hourly_units.temperature_2m, "°F");
  assert.equal(item.hourly_units.wind_speed_10m, "mp/h");
  assert.equal(item.timezone, "America/New_York");

  const days = new Map<string, Hour[]>();
  for (let i = 0; i < n; i++) {
    const day = h.time[i].slice(0, 10);              // local date; never new Date(h.time[i]) on the device
    const row: Hour = {
      time: h.time[i], tempF: h.temperature_2m[i], feelsF: h.apparent_temperature[i],
      rainPct: h.precipitation_probability[i], code: h.weather_code[i], windMph: h.wind_speed_10m[i],
      gustMph: h.wind_gusts_10m[i], uv: h.uv_index[i], isDay: h.is_day[i] === 1,
    };
    days.set(day, [...(days.get(day) ?? []), row]);
  }
  return days;
}

const forecast = asList(load("forecast-2-beaches.json"));
assert.equal(forecast.length, 2);                        // same order as requested coordinates
assert.equal(forecast[0].location_id, undefined);        // observed: first item has no location_id
assert.equal(forecast[1].location_id, 1);

const southBeach = parseForecast(forecast[0]);
assert.deepEqual([...southBeach.keys()], ["2026-12-01", "2026-12-02"]);
const noon = southBeach.get("2026-12-01")!.find((r) => r.time.endsWith("T12:00"))!;
assert.equal(noon.tempF, 79.9);
assert.equal(noon.uv, 3.2);

// Fort Lauderdale had showers (WMO 80, 81) at 16:00-17:00 on Dec 1.
const ftl = parseForecast(forecast[1]);
const showers = ftl.get("2026-12-01")!.filter((r) => [80, 81, 82].includes(r.code)).map((r) => r.time.slice(11));
assert.deepEqual(showers, ["16:00", "17:00"]);

// Marine: heights in ft as requested, but SST arrives in °C even with length_unit=imperial.
const marine = asList(load("marine-south-beach.json"))[0];
assert.equal(marine.hourly_units.wave_height, "ft");
assert.equal(marine.hourly_units.sea_surface_temperature, "°C");
const sstF = (c: number) => Math.round((c * 9 / 5 + 32) * 10) / 10;
assert.equal(sstF(marine.hourly.sea_surface_temperature[12]), 78.3);   // 25.7 °C
assert.ok(Math.max(...marine.hourly.wave_height) < 1.3);               // a flat day: < 1.3 ft

// Error body: surface the reason, don't retry.
assert.throws(() => asList(load("error-forecast-days.json")), /Allowed range 0 to 16/);

console.log("ok: parsed 2 beaches x", southBeach.size, "days; SST noon", sstF(marine.hourly.sea_surface_temperature[12]), "°F");
