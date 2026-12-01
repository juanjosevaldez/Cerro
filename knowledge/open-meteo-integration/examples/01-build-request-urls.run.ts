// Example 1: build correct Forecast and Marine URLs for several beaches in ONE request each.
import assert from "node:assert/strict";
import { forecastUrl, marineUrl, type Beach } from "./openmeteo.ts";

const beaches: Beach[] = [
  { id: "south-beach", lat: 25.7826, lon: -80.13 },
  { id: "fort-lauderdale", lat: 26.1224, lon: -80.103 },
];

const f = new URL(forecastUrl(beaches));
assert.equal(f.origin + f.pathname, "https://api.open-meteo.com/v1/forecast");
assert.equal(f.searchParams.get("latitude"), "25.7826,26.1224");      // one call, two beaches
assert.equal(f.searchParams.get("longitude"), "-80.13,-80.103");
assert.equal(f.searchParams.get("timezone"), "America/New_York");     // required with daily variables
assert.equal(f.searchParams.get("wind_speed_unit"), "mph");
assert.equal(f.searchParams.get("temperature_unit"), "fahrenheit");
assert.ok(f.searchParams.get("hourly")!.split(",").includes("weather_code"));

const m = new URL(marineUrl(beaches));
assert.equal(m.hostname, "marine-api.open-meteo.com");
assert.equal(m.searchParams.get("cell_selection"), "sea");           // beach point must be a water cell
assert.equal(m.searchParams.get("length_unit"), "imperial");

// Same request -> same string (stable cache key) regardless of call order.
assert.equal(forecastUrl(beaches), forecastUrl([...beaches]));

// Reject what the API would reject (it returns HTTP 400 for forecast_days=20) before spending a call.
assert.throws(() => forecastUrl(beaches, 20), RangeError);
assert.throws(() => marineUrl(beaches, 9), RangeError);

console.log(f.toString());
console.log("ok: URLs are correct");
