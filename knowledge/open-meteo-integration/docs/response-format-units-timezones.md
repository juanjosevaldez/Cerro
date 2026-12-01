# Response format, units and time zones

Sources: https://open-meteo.com/en/docs (API response section), plus real responses recorded 2026-12-01 in `../examples/fixtures/`.

## Shape (single location)
Top-level fields: `latitude`, `longitude`, `elevation`, `generationtime_ms`, `utc_offset_seconds`, `timezone`, `timezone_abbreviation`, `hourly`, `hourly_units`, `daily`, `daily_units`, `current`.
- `hourly.time` is an array of local ISO-8601 strings without offset (e.g. `"2026-12-01T09:00"`), or Unix seconds with `timeformat=unixtime`.
- Every other `hourly.<var>` array has the same length as `hourly.time`, index-aligned.
- Units are in `hourly_units` / `daily_units`. Real values: `"°F"`, `"%"`, `"inch"`, `"wmo code"`, **`"mp/h"`** (not "mph"), `"°"`, `""` for UV index and `is_day`.

## Several locations
- "To return data for multiple locations the JSON output changes to a list of structures." The order matches the request.
- Observed: the second and later items carry `location_id` (1, 2, …); the first has none. Match by array position, not by coordinates (coordinates are snapped to the model grid).

## Errors
HTTP **400** with body `{"error": true, "reason": "…"}`. Real example: `{"error":true,"reason":"Forecast days is invalid. Allowed range 0 to 16. Given 20."}`. Show `reason` in logs, a friendly message to users, and never retry a 400.

## Time zones (important for "today")
- Send `timezone=America/New_York`. Then `hourly.time` strings are already local beach time; group hours into days by the first 10 characters (`YYYY-MM-DD`). Do **not** parse them with `new Date(str)` in the browser: a string without offset is read in the **device's** zone, which may differ from Florida's.
- `utc_offset_seconds` is −18000 in winter (EST) and −14400 in summer (EDT). On DST change days a local day has 23 or 25 hours; code must not assume 24.
- Daily `sunrise`/`sunset` are local strings too (e.g. `"2026-12-01T06:50"`).
