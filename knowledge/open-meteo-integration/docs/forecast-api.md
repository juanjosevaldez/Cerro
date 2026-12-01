# Open-Meteo Forecast API

Source: https://open-meteo.com/en/docs (read 2026-12-01)

## Endpoint
`GET https://api.open-meteo.com/v1/forecast`. No API key.

## Parameters we use
| Parameter | Value for Beach Day | Notes from the docs |
|---|---|---|
| `latitude`, `longitude` | comma-separated lists for several beaches | "To return data for multiple locations the JSON output changes to a list of structures." |
| `hourly` | `temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index,is_day` | comma-separated variable names |
| `daily` | **App requests exactly `sunrise,sunset,uv_index_max`** (`DAILY_WEATHER` in `src/api/`; the recorded fixtures contain these three plus `time`). Other daily variables exist (list below) but are not requested. | "If daily weather variables are specified, parameter timezone is required." |
| `timezone` | `America/New_York` | `auto` "resolves the time zone from the coordinates"; for several coordinates a comma-separated list of zones is allowed |
| `forecast_days` | `7` by default; the app accepts integers **1–16** and throws a `RangeError` otherwise (marine: 1–8) | API range is **0–16** (the API rejects 20 with HTTP 400; see the recorded error fixture) |
| `temperature_unit` | `fahrenheit` | default celsius |
| `wind_speed_unit` | `mph` | default km/h |
| `precipitation_unit` | `inch` | default mm |
| `models` | omit (best match) | Florida is covered by NCEP GFS (hourly updates), HRRR, RRFS, NBM. NAM was discontinued 2026-11-01 |
| `past_days`, `forecast_hours` | not used | |
| `cell_selection` | `land` (default) for weather | `land` finds "a suitable grid-cell on land with similar elevation"; `sea` prefers sea cells; `nearest` the nearest cell |

## Variables (meaning for scoring)
- Hourly: `temperature_2m`, `apparent_temperature` (feels-like), `precipitation_probability` (%), `precipitation` (inch), `weather_code` (WMO), `cloud_cover` (%), `wind_speed_10m`, `wind_gusts_10m`, `wind_direction_10m` (°, direction the wind comes **from**), `uv_index`, `uv_index_clear_sky`, `is_day` (0/1), `cape`.
- Daily: `sunrise`, `sunset`, `daylight_duration`, `sunshine_duration`, `uv_index_max`, `precipitation_probability_max`, `wind_gusts_10m_max`, `wind_direction_10m_dominant`, `weather_code`.
- Current: `temperature_2m`, `apparent_temperature`, `weather_code`, `wind_speed_10m`, `wind_gusts_10m`, `precipitation`, `is_day`…

## WMO weather codes (from the docs table)
| Code | Meaning |
|---|---|
| 0 | Clear sky |
| 1, 2, 3 | Mainly clear, partly cloudy, overcast |
| 45, 48 | Fog, depositing rime fog |
| 51, 53, 55 | Drizzle: light, moderate, dense |
| 56, 57 | Freezing drizzle |
| 61, 63, 65 | Rain: slight, moderate, heavy |
| 66, 67 | Freezing rain |
| 71, 73, 75, 77 | Snow, snow grains |
| 80, 81, 82 | Rain showers: slight, moderate, violent |
| 85, 86 | Snow showers |
| 95 | Thunderstorm |
| 96, 99 | Thunderstorm with slight / heavy hail |

Beach Day treats **95, 96, 99** as a hard "no-go" gate.
