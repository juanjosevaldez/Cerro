---
name: weather-marine-domain
description: "Weather, marine and beach-safety knowledge for South Florida: waves and swell, wind, UV, heat, lightning, rip currents, flags and hurricane season, with official sources. Use when judging conditions, setting thresholds or writing safety-related text."
user-invocable: false
---

# Weather and marine domain (South Florida)

Details and sources: `docs/01-beach-day-scoring.md`.

- **Lightning:** NWS rule "When thunder roars, go indoors" and wait 30 minutes after the last thunder. WMO codes 95/96/99 gate the hour and the hour after.
- **Heat (NWS heat index bands):** Caution 80–90 °F; Extreme Caution 90–103 °F; Danger 103–124 °F; Extreme Danger ≥ 125 °F. In direct sun the heat index can be up to 15 °F higher. Open-Meteo `apparent_temperature` is not the NWS formula, so use the bands as guidance.
- **UV (EPA):** 1–2 low; 3–7 protection needed (shade late morning to mid-afternoon, SPF 15+); 8+ extra protection. South Florida middays often reach 8–11+, so UV drives advice more than the verdict.
- **Waves:** short periods (< 6 s) feel choppy; long-period swell can bring stronger surf and currents. Onshore wind adds chop.
- **Rip currents:** NWS rates risk low, moderate or high in Surf Zone Forecasts (NWS Miami for South Florida). Rip currents form near groins, jetties, reefs and piers even at low risk. **Decision D2:** link to NWS; never estimate rip-current risk.
- **Flags:** Florida's uniform beach warning flags program (F.S. 380.276, run by the Department of Environmental Protection). Flags are posted locally; tell users to check them.
- **Hurricane season:** June–November. A future NHC banner should override the score.
- **Sargassum, jellyfish, water quality:** not available from our data; never imply otherwise.
