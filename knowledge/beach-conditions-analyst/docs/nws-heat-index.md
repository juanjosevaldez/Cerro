# NWS heat index bands

Source: National Weather Service, "What is the heat index?" https://www.weather.gov/ama/heatindex (read 2026-12-01)

| Category | Heat index | Effect (quoted) |
|---|---|---|
| Caution | 80–90 °F | "Fatigue possible with prolonged exposure and/or physical activity" |
| Extreme Caution | 90–103 °F | "Heat stroke, heat cramps, or heat exhaustion possible with prolonged exposure and/or physical activity" |
| Danger | 103–124 °F | "Heat cramps or heat exhaustion likely, and heat stroke possible…" |
| Extreme Danger | ≥ 125 °F | "Heat stroke highly likely" |

Also quoted: "the heat index values in the chart above are for shady locations. If you are exposed to direct sunlight, the heat index value can be increased by up to 15°F."

NWS Melbourne (East-Central Florida) heat threat levels: "Very Low" around 105 °F in July–August; "High" 113–117 °F; "Extreme" ≥ 118 °F (https://www.weather.gov/mlb/heat_threat).

## How Beach Day uses it
- Hard gate at apparent temperature **≥ 103 °F** (start of "Danger").
- Comfort ramp: full marks 78–90 °F, falling to 0 at 103 °F.
- Caveat: Open-Meteo's `apparent_temperature` is not computed with the NWS heat-index formula. Use the bands as guidance and say "feels like", not "heat index", in the UI.
