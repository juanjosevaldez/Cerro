# 1. Use case and Beach Day scoring

**Goal:** a person in South Florida picks a beach and sees, at a glance, whether **today and the next few days** are good beach days, and why.

This file covers the user problem, the Open-Meteo data we can get, and a scoring model with thresholds tied to sources. Where a threshold is a design choice rather than an official figure, it is marked **(heuristic)** so the team can tune it.

---

## 1.1 User and use case

| Who | What they want | What the app must show |
|---|---|---|
| Local beachgoer | "Should I go today or Saturday?" | One verdict per day (Great / Good / Fair / Poor / No-go) plus up to 3 reasons that drove it |
| Family with kids | Calm, warm water; avoid storms and strong sun | Waves, water temperature, UV, thunderstorm risk |
| Visitor | Which beach near me is best this week | Compare beaches for the same day |
| Swimmer / snorkeler | Flat water, light wind | Wave height and period, wind speed and gusts |

**Out of scope (and the app must say so):** lifeguard flags, rip-current warnings, jellyfish / sargassum, water-quality advisories, beach closures. Open-Meteo does not provide these. The app must never present its score as a safety guarantee (see §1.6).

---

## 1.2 Data sources (Open-Meteo)

No API key. Free for **non-commercial** use with limits of **< 600 calls/min, 5,000/hour, 10,000/day, 300,000/month**. Data is **CC BY 4.0**, so the UI must credit Open-Meteo. A site with **subscriptions or ads** counts as commercial use and needs a paid plan. ([Terms](https://open-meteo.com/en/terms))

### Forecast API: `https://api.open-meteo.com/v1/forecast`

([docs](https://open-meteo.com/en/docs)) Relevant parameters: `latitude`, `longitude`, `hourly`, `daily`, `current`, `timezone` (use `America/New_York`), `forecast_days` (max **16**), `temperature_unit=fahrenheit`, `wind_speed_unit=mph`, `precipitation_unit=inch`, `models` (default "best match"; for Florida, NCEP GFS / HRRR / RRFS / NBM are listed).

| Variable | Level | Use in scoring |
|---|---|---|
| `temperature_2m`, `apparent_temperature` | hourly | Air comfort, heat stress |
| `relative_humidity_2m`, `dew_point_2m` | hourly | Mugginess (optional) |
| `precipitation_probability`, `precipitation`, `showers` | hourly | Rain |
| `weather_code` (WMO) | hourly / daily | Thunderstorm gate (95, 96, 99) |
| `cloud_cover` | hourly | Sun vs overcast |
| `wind_speed_10m`, `wind_gusts_10m`, `wind_direction_10m` | hourly | Wind comfort; onshore/offshore |
| `uv_index`, `uv_index_clear_sky` | hourly | Sun-burn risk |
| `cape` | hourly | Optional extra storm signal |
| `is_day` | hourly | Limit to daylight |
| `sunrise`, `sunset`, `uv_index_max`, `precipitation_probability_max`, `wind_gusts_10m_max`, `sunshine_duration`, `daylight_duration` | daily | Day summary |

WMO weather codes in the docs: 0 clear, 1–3 mainly clear → overcast, 45/48 fog, 51–57 drizzle, 61–67 rain, 80–82 showers, **95 thunderstorm, 96/99 thunderstorm with hail**.

### Marine API: `https://marine-api.open-meteo.com/v1/marine`

([docs](https://open-meteo.com/en/docs/marine-weather-api)) Parameters: `forecast_days` (**0–8**, so the app can show at most ~7 full days with waves), `length_unit` (`imperial` gives feet), `timezone`, `cell_selection` (`land` | `sea` | `nearest`; use **`sea`** for a beach point so the grid cell is water).

| Variable | Use |
|---|---|
| `wave_height` | Main surf/swim signal |
| `wave_period`, `wave_peak_period` | Short-period chop vs long-period swell |
| `wind_wave_height`, `swell_wave_height`, `swell_wave_period`, `swell_wave_direction` | Explain "choppy" vs "swell" |
| `sea_surface_temperature` | Water comfort |
| `ocean_current_velocity`, `sea_level_height_msl` | Display only; see caveat |

Daily: `wave_height_max`, `swell_wave_height_max`, `wave_period_max`, `wave_direction_dominant`.

**Caveats from the docs (must reach the UI):** models run at ~8 km (MeteoFrance MFWAM/SMOC), 9 km (ECMWF WAM) or ~25 km (GFS Wave). *"Accuracy at coastal areas is limited. This is not suitable for coastal navigation and does not replace your nautical almanac."* Sea-level (tide) height "may be completely unreliable" near complex coasts. **Do not show tide times derived from this.** If tides become a feature, use NOAA CO-OPS tide predictions (follow-up research).

### Example requests

```
https://api.open-meteo.com/v1/forecast?latitude=25.7826&longitude=-80.1341
  &hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index,is_day
  &daily=sunrise,sunset,uv_index_max,precipitation_probability_max,wind_gusts_10m_max,weather_code
  &timezone=America%2FNew_York&forecast_days=7&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch

https://marine-api.open-meteo.com/v1/marine?latitude=25.7826&longitude=-80.1341
  &hourly=wave_height,wave_period,swell_wave_height,swell_wave_period,wind_wave_height,sea_surface_temperature
  &daily=wave_height_max
  &timezone=America%2FNew_York&forecast_days=7&length_unit=imperial&cell_selection=sea
```

Both APIs accept comma-separated `latitude`/`longitude` lists, so one call can fetch several beaches (useful for a "compare beaches" view and for staying under the rate limits).

---

## 1.3 Starter beach list

Coordinates are **approximate** (public map centroids; reviewed from memory on 2026-12-01 and not checked on a live map, so still **unverified**). Open-Meteo snaps marine requests to the nearest sea cell (`cell_selection=sea`). Verify each on a map and nudge points onto the sand/shoreline before launch. `facesDeg` is the compass bearing the beach faces (`E` = 90, `E/SE` = 112, `S` = 180, `W` = 270). Bahia Honda uses 180 (the Atlantic-side beaches); Gulf-side coves face north, so onshore detection there is approximate. Store them in a static `beaches.json` with an `orientation` (compass bearing the beach faces) so the scorer can tell onshore from offshore wind.

| id | Beach | Lat | Lon | Faces |
|---|---|---|---|---|
| `south-beach` | South Beach, Miami Beach | 25.7826 | -80.1300 | E |
| `crandon` | Crandon Park, Key Biscayne | 25.7090 | -80.1540 | E |
| `bill-baggs` | Bill Baggs Cape Florida | 25.6670 | -80.1560 | E/SE |
| `haulover` | Haulover Beach | 25.9030 | -80.1220 | E |
| `hollywood` | Hollywood Beach | 26.0112 | -80.1160 | E |
| `fort-lauderdale` | Fort Lauderdale Beach | 26.1224 | -80.1030 | E |
| `deerfield` | Deerfield Beach | 26.3170 | -80.0740 | E |
| `delray` | Delray Beach | 26.4615 | -80.0590 | E |
| `palm-beach` | Palm Beach (Midtown) | 26.7056 | -80.0350 | E |
| `jupiter` | Jupiter Beach | 26.9342 | -80.0690 | E |
| `bahia-honda` | Bahia Honda State Park (Keys) | 24.6560 | -81.2770 | S/N (Atlantic & Gulf sides) |
| `naples` | Naples Beach | 26.1400 | -81.8070 | W (Gulf) |

---

## 1.4 Scoring model

### Principles

1. **Score hours, then days.** Compute a 0–100 score for each daylight hour in a "beach window" (default 9:00–17:00 local, clipped to sunrise/sunset), then aggregate to a day. The day verdict uses the **best contiguous 3-hour block** (people go to the beach for a few hours, not all day), and the UI also shows the daily average.
2. **Hard gates first, weighted score second.** Some conditions make a day "No-go" regardless of sunshine.
3. **Always explain.** Each sub-score yields a short reason ("Thunderstorms likely after 2 pm", "Waves 4–5 ft, choppy"). Show up to 3 negative reasons (1 when nothing is weak; see §1.5).
4. **Deterministic and pure.** The scorer is a pure function `score(hourlyWeather, hourlyMarine, beach, prefs) → result`, which makes it easy to unit-test (see [05](05-testing-and-accessibility.md)).

### Hard gates (force verdict to "No-go" for the affected hours)

| Condition | Rule | Source |
|---|---|---|
| Thunderstorm | `weather_code` ∈ {95, 96, 99} | NWS: *"When thunder roars, go indoors – and stay there for 30 minutes after the last clap of thunder."* ([NWS Melbourne lightning rules](https://www.weather.gov/mlb/lightning_rules)). Also gate the hour **after** a storm hour. |
| Extreme heat | Apparent temp ≥ 103 °F | NWS heat index "Danger" band 103–124 °F ([NWS heat index](https://www.weather.gov/ama/heatindex)) |
| Very rough sea | `wave_height` ≥ 6 ft **(heuristic)** | Rough-surf proxy; NWS issues rip-current risk separately (see §1.6) |
| Gale-force gusts | `wind_gusts_10m` ≥ 39 mph **(heuristic)** | Beaufort 8 starts at ~39 mph |

### Weighted sub-scores (each 0–100)

| Factor | Weight | 100 (ideal) | Falls to 0 at | Notes / source |
|---|---|---|---|---|
| **Rain** | 25% | `precipitation_probability` ≤ 10% and `precipitation` = 0 | ≥ 70% or ≥ 0.1 in/h | **(heuristic)** South Florida summer showers are short; weight probability by hour |
| **Waves** | 20% | 0.5–2 ft | ≥ 5 ft | **(heuristic)**; penalise short `wave_period` (< 6 s) as "choppy". Surfing mode could invert this (future) |
| **Wind** | 15% | 4–12 mph sustained, gusts < 18 mph | sustained ≥ 25 mph or gusts ≥ 35 mph | **(heuristic)**; a light breeze is pleasant on hot days. Onshore wind adds chop: if wind blows from the sea toward the beach (`orientation ± 60°`), add 10 points of wave penalty |
| **Air comfort** | 15% | Apparent temp 78–90 °F | ≤ 65 °F or ≥ 103 °F | Upper bound follows NWS "Caution" 80–90 °F / "Extreme Caution" 90–103 °F bands ([NWS](https://www.weather.gov/ama/heatindex)). Note: Open-Meteo's `apparent_temperature` is not the NWS heat index formula; the bands are guidance |
| **Sun / clouds** | 10% | `cloud_cover` 10–50% | 100% overcast | **(heuristic)** |
| **Water temp** | 10% | SST 78–86 °F | ≤ 68 °F | **(heuristic)**; SST is an ~8 km model value, not a beach thermometer |
| **UV** | 5% (and a badge) | UV ≤ 7 | ≥ 11 | EPA scale: 1–2 low, 3–7 *"Protection needed… Seek shade during late morning through mid-afternoon"*, 8+ *"Extra protection needed"* ([EPA](https://www.epa.gov/sunsafety/uv-index-scale-0)). South Florida midday UV is routinely 8–11+, so **UV should mostly drive advice ("SPF + shade 11–3"), not the verdict** |

Use piecewise-linear ramps between the "100" and "0" points. Day score = mean of hourly scores in the best 3-hour block.

Extras in the implementation **(heuristic)**: water above 86 °F falls linearly to 0 at 95 °F; short-period chop only applies from 1.5 ft; the onshore wave penalty only applies when wind is at least 10 mph; a factor whose input is missing or NaN is skipped (weights re-normalise), never scored as zero.

### Comfort caps (heuristic)

A weighted mean lets one bad factor hide behind good ones: with the weights above, 5 ft choppy waves with a 20 mph onshore wind still leave an otherwise ideal hour at 69 "fair", and a 70% rain chance leaves 75 "good". So each hour score is also limited by two caps, and the lower cap wins:

| Cap | Rule | Effect |
|---|---|---|
| Worst core factor | `49 + 51 × min(rain, waves, wind, air) / 100` | Any of rain, waves, wind or air comfort at its zero point holds the hour at 49 or less ("poor"). A worst factor of 70 still allows 85 ("great"). |
| Sun | `60 + 40 × sun / 100` | A fully overcast hour cannot beat 60 ("fair"). "Great" (85) needs cloud cover of about 72% or less; 50% cloud or less is uncapped. |

Why: spec test case 3 (docs/05 §5.1) expects "poor" for 5 ft waves, 5 s period and onshore 20 mph, and the real 2026-12-01 South Beach day (calm, warm, 64–100% cloud) scored 92 "great" although it was grey. The caps change both without changing the weights (so rain 25 / waves 20 / wind 15 / air 15 / sun 10 / water 10 / UV 5 still hold). The wave cap is a comfort limit about chop and surf, **not a rip-current proxy**: it does not estimate current risk, and the NWS link stays (D2, §1.6). Sources: none official; both caps are design choices to be tuned with real users. Result for 2026-12-01 South Beach: 80 "good" (best window 9 am–12 pm; the 9 am hour is 63 and the grey afternoon hours are 60).

Reason wording for water: "Cool water: 72 °F" below the ideal band and "Very warm water: 90 °F" above it (previously every weak water score read "Cool water").

### Verdict bands

| Score | Verdict | Colour token (also icon + text, never colour alone) |
|---|---|---|
| 85–100 | Great beach day | `--great` |
| 70–84 | Good | `--good` |
| 50–69 | Fair | `--fair` |
| 1–49 | Poor | `--poor` |
| gated | No-go | `--nogo` |

### User preferences (v2)

Let users pick a profile that swaps weights: **Swim/family** (default), **Sunbathe** (less weight on waves, more on clouds/rain), **Surf** (inverts wave ramp: 3–6 ft and period ≥ 8 s is good; offshore wind is good).

### Confidence

Forecast skill drops with lead time. Show a confidence label: days 0–2 "High", 3–4 "Medium", 5–7 "Low" **(heuristic)**. Optionally use the `NCEP HGEFS` ensemble or compare two `models` to widen the label when they disagree (future).

---

## 1.5 Output shape (contract for UI and tests)

```ts
type HourResult = {
  time: string;              // "YYYY-MM-DDTHH:MM", America/New_York
  score: number;             // 0–100; 0 when gated
  gated: string | null;      // "Thunderstorm", "Thunderstorm nearby", "Dangerous heat", "Very rough sea", "Gale-force gusts"
  sub: Partial<Record<"rain" | "waves" | "wind" | "air" | "sun" | "water" | "uv", number>>; // 0–100, missing factors absent
  airF: number; feelsF: number; rainPct: number; windMph: number; gustMph: number; uv: number; cloudPct: number;
  waveFt: number | null;     // null when marine data is missing
  sstF: number | null;       // sea-surface temperature in °F (converted from °C); null when missing
  code: number;              // WMO weather code
};

type DayResult = {
  date: string;              // YYYY-MM-DD, America/New_York
  verdict: "great" | "good" | "fair" | "poor" | "no-go";
  score: number;             // 0–100, NaN-free; mean of the best contiguous 3-hour block
  dailyAverage: number;      // 0–100; mean of all hour scores in the beach window (0 when the window is empty)
  bestWindow: { start: string; end: string } | null;
  reasons: string[];         // 1–3, plain language, worst factors first (see below)
  uvMax: number; uvAdvice: string;
  waveFtMax: number | null;  // null beyond marine horizon (8 days)
  waterTempF: number | null;
  confidence: "high" | "medium" | "low";
  insufficientData?: boolean; // true only when the beach window has fewer than 3 forecast hours; omitted otherwise
  hours: HourResult[];       // beach-window hours, for the detail chart
};
```

**Reasons: 1–3 per day (decided).** Up to 3 reasons, worst factors first (gates, then factors scoring below 70). A day with no weak factor returns exactly one reason, "Calm, warm and mostly dry". UI code must not assume 2 or 3. Wording (each under about 40 characters): "Mostly cloudy, less sun", "Very strong sun: use sunscreen", "Water temperature unavailable", "Cool water: 72 °F", "Very warm water: 90 °F", "Windy: gusts to 30 mph", "Choppy water: waves up to 5 ft".

**Not enough data.** If the beach window (9:00–17:00 clipped to sunrise/sunset) holds fewer than 3 forecast hours, for example a cut-off last forecast day, no 3-hour block exists. The result has `insufficientData: true`, `verdict: "no-go"`, `score: 0`, `bestWindow: null` and the single reason "Not enough forecast hours". The UI should show this as missing data, not as bad weather. A day whose hours are all gated is a real "no-go" and leaves `insufficientData` unset.

---

## 1.6 Safety and honesty requirements

- The app scores **comfort**, not **safety**. Fixed footer text: "Forecast data © Open-Meteo (CC BY 4.0). Not a safety service. Check lifeguard flags and the National Weather Service before swimming."
- **Rip currents:** NWS defines Low (*"life threatening rip currents often occur in the vicinity of groins, jetties, reefs, and piers"*), Moderate (*"possible"*) and High (*"likely"*) risk, published in Surf Zone Forecasts by coastal offices ([NWS](https://www.weather.gov/safety/ripcurrent-forecasts)). South Florida is NWS Miami (MFL). **Decided (D2):** the app **links** to the NWS Surf Zone Forecast and does not derive a rip-current rating from wave height or any other proxy.
- **Beach flags:** Florida's uniform warning-flag program is coordinated by the Department of Environmental Protection under [F.S. 380.276](https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0300-0399/0380/Sections/0380.276.html); flag colours and meanings are set by DEP rule. Flags are posted by local lifeguards and are not available from Open-Meteo, so the app should tell users to check them on arrival.
- Hurricane season (June–November): if NHC has an active storm affecting South Florida, a banner should take priority over the score (future; data source: NHC).

---

## Sources

- Open-Meteo Forecast API docs — https://open-meteo.com/en/docs
- Open-Meteo Marine API docs — https://open-meteo.com/en/docs/marine-weather-api
- Open-Meteo Terms — https://open-meteo.com/en/terms
- EPA UV Index Scale — https://www.epa.gov/sunsafety/uv-index-scale-0
- NWS Heat Index — https://www.weather.gov/ama/heatindex
- NWS lightning rules (Melbourne) — https://www.weather.gov/mlb/lightning_rules
- NWS rip-current forecasts — https://www.weather.gov/safety/ripcurrent-forecasts
- Florida Statutes 380.276 (beach warning flags) — https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0300-0399/0380/Sections/0380.276.html
- Found via: https://mcp-api.netlify.app/ (API directory)
