---
name: open-meteo-apis
description: "Open-Meteo Forecast and Marine API details for Beach Day: endpoints, variables, parameters, horizons, limits, terms and attribution. Use when building or changing API requests, parsing responses, or checking what data is available."
user-invocable: false
---

# Open-Meteo APIs

Full reference: `docs/01-beach-day-scoring.md` §1.2. Official: https://open-meteo.com/en/docs and https://open-meteo.com/en/docs/marine-weather-api

- Forecast: `https://api.open-meteo.com/v1/forecast`, up to 16 days.
  - Hourly: `temperature_2m, apparent_temperature, precipitation_probability, precipitation, weather_code, cloud_cover, wind_speed_10m, wind_gusts_10m, wind_direction_10m, uv_index, is_day`.
  - Daily: `sunrise, sunset, uv_index_max, precipitation_probability_max, wind_gusts_10m_max, weather_code`.
- Marine: `https://marine-api.open-meteo.com/v1/marine`, `forecast_days` 0–8.
  - Hourly: `wave_height, wave_period, swell_wave_height, swell_wave_period, wind_wave_height, sea_surface_temperature`.
  - Always `cell_selection=sea`.
- Always send `timezone=America/New_York`, `temperature_unit=fahrenheit`, `wind_speed_unit=mph`, `precipitation_unit=inch`, `length_unit=imperial`.
- Batch beaches: comma-separated `latitude`/`longitude` lists in one request; the response is an array in the same order.
- No API key. Free tier is non-commercial only: < 600/min, 5,000/hour, 10,000/day, 300,000/month. Ads or subscriptions make it commercial (needs a paid plan).
- Licence CC BY 4.0: the UI must show "Weather data by Open-Meteo.com" with a link.
- Marine caveats: coastal accuracy is limited; do not show tides from `sea_level_height_msl`.
- Verified on real responses (2026-12-01, fixtures in `knowledge/open-meteo-integration/examples/fixtures/`):
  - Marine `sea_surface_temperature` comes back in **°C** even with `length_unit=imperial`; convert it yourself.
  - Wind units read `"mp/h"`.
  - For several beaches, items after the first carry `location_id`; match by position.
  - Errors are HTTP 400 `{"error":true,"reason":"…"}`.
  - Returned coordinates are snapped to the model grid.
- Do not build a rip-current rating from this data (decision D2).
- WMO codes: 0 clear; 1–3 partly cloudy → overcast; 45/48 fog; 51–57 drizzle; 61–67 rain; 80–82 showers; 95 thunderstorm; 96/99 thunderstorm with hail.
