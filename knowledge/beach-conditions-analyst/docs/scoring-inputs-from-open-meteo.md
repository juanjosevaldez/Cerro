# Scoring inputs from Open-Meteo

Sources: https://open-meteo.com/en/docs, https://open-meteo.com/en/docs/marine-weather-api; real responses in `../../open-meteo-integration/examples/fixtures/` (recorded 2026-12-01).

| Factor | Field (units as requested) | Notes |
|---|---|---|
| Rain | `precipitation_probability` (%), `precipitation` (inch) | hourly |
| Storms | `weather_code` (WMO) | 95/96/99 = thunderstorm |
| Air | `apparent_temperature` (°F) | feels-like |
| Wind | `wind_speed_10m`, `wind_gusts_10m` ("mp/h"), `wind_direction_10m` (° from) | onshore if the wind comes from the sea side of the beach |
| Sun | `cloud_cover` (%), `is_day` | |
| UV | `uv_index` | advice + 5% weight |
| Waves | `wave_height` (ft), `wave_period` (s) | marine API, `cell_selection=sea`, ≤ 8 days |
| Water | `sea_surface_temperature` (**°C** even with imperial lengths) | convert to °F |

Daylight window: clip 09:00–17:00 to `sunrise`/`sunset` (on 2026-12-01 at South Beach: 06:50–17:28).
