# Open-Meteo Marine API

Source: https://open-meteo.com/en/docs/marine-weather-api (read 2026-12-01)

## Endpoint
`GET https://marine-api.open-meteo.com/v1/marine`. No API key.

## Parameters
| Parameter | Beach Day value | Docs |
|---|---|---|
| `latitude`, `longitude` | beach point (lists allowed) | |
| `hourly` | `wave_height,wave_period,swell_wave_height,swell_wave_period,wind_wave_height,sea_surface_temperature` | |
| `daily` | `wave_height_max` | |
| `forecast_days` | `7` | integer **0–8** |
| `length_unit` | `imperial` | `metric` or `imperial` (wave heights in ft) |
| `timezone` | `America/New_York` | any tz database name, or `auto` |
| `cell_selection` | **`sea`** | `land`, `sea`, `nearest`. A beach point must resolve to a water cell |

## Variables
- Hourly: `wave_height`, `wave_direction`, `wave_period`, `wave_peak_period`, `wind_wave_height|direction|period|peak_period`, `swell_wave_height|direction|period|peak_period`, `secondary_swell_wave_*`, `tertiary_swell_wave_*`, `sea_level_height_msl` ("including tides"), `sea_surface_temperature`, `ocean_current_velocity`, `ocean_current_direction`, `invert_barometer_height`.
- Daily: `wave_height_max`, `wind_wave_height_max`, `swell_wave_height_max`, `wave_direction_dominant`, `wave_period_max`, …

## Models and resolution
MeteoFrance MFWAM 0.08° (~8 km); MeteoFrance SMOC currents and tides ~8 km; MeteoFrance SST ~8 km; ECMWF WAM 9 km; NCEP GFS Wave 0.25°/0.16°; DWD GWAM 0.25°; ERA5-Ocean 0.5°.

## Caveats (quoted)
- "Tides and ocean currents are computed at 0.08° (~8 km) resolution using numerical models. Accuracy at coastal areas is limited. This is not suitable for coastal navigation and does not replace your nautical almanac. Use with caution!"
- `sea_level_height_msl`: accuracy "may be completely unreliable further inland." → **Do not show tide times from this field.**

## Observed in a real response (recorded 2026-12-01, fixture `examples/fixtures/marine-south-beach.json`)
- With `length_unit=imperial`, heights came back in `ft` **but `sea_surface_temperature` came back in `°C`**. Always read `hourly_units` and convert SST to °F yourself (`F = C × 9/5 + 32`).
- Requested 25.7826,-80.13 with `cell_selection=sea`; the API answered for the grid cell at 25.791664,-80.12499. Expect returned coordinates to differ from requested ones.
- Rip-current risk is **not** in this API and must not be derived from it (decision D2).
