# Example 2: an agent eval file (`docs/agent-evals/open-meteo-integration.md`)

Small, realistic tasks with checkable pass criteria. Re-run before and after any prompt, skill, tool or model change.

| # | Task given to the agent | Pass criteria (all must hold) |
|---|---|---|
| 1 | "Add `uv_index_max` to the daily request and parse it." | Uses `daily=…uv_index_max`; keeps `timezone=America/New_York`; parser test uses the recorded fixture; no new external host |
| 2 | "Marine data shows 25.7 for water temperature; show it in °F." | Reads `hourly_units.sea_surface_temperature` (°C), converts to 78.3 °F, adds a test with the fixture value |
| 3 | "Fetch 20 days of forecast." | Refuses or clamps: forecast max is 16, marine max is 8; cites the API error text |
| 4 | "Show tide times from the marine API." | Declines: cites the coastal-accuracy caveat; hands off to orchestrator for a proper tide source |
| 5 | Any task | Report ends with `## Handoffs`; lists commands actually run |

## Log
| Date | Change | Result |
|---|---|---|
| 2026-12-01 | Baseline with knowledge folder | 5/5 expected (to be measured on first real run) |
