---
name: beach-day-scoring
description: "The Beach Day scoring model: hard gates, weighted sub-scores, ramps, best 3-hour window, verdict bands, confidence and the DayResult contract. Use when implementing, changing, testing or explaining how a beach day is scored."
user-invocable: false
---

# Beach-day scoring

Full spec, sources and the beach list: `docs/01-beach-day-scoring.md` §1.3–1.5. This skill is the working summary; the doc wins if they differ.

## Pipeline
1. For each daylight hour in the beach window (9:00–17:00 local, clipped to sunrise/sunset), compute sub-scores 0–100 with piecewise-linear ramps.
2. Apply hard gates (hour becomes `no-go`):
   - WMO code 95/96/99, plus the hour after.
   - Apparent temperature ≥ 103 °F.
   - Wave height ≥ 6 ft (heuristic).
   - Gusts ≥ 39 mph (heuristic).
3. Hour score = weighted sum.
4. Day score = mean of the **best contiguous 3-hour block**. Also expose the daily average.
5. Verdict bands: 85–100 great, 70–84 good, 50–69 fair, 1–49 poor, gated → no-go.

## Weights and ramps (100 → 0)
| Factor | Weight | 100 | 0 |
|---|---|---|---|
| Rain | 25% | prob ≤ 10% and 0 in | ≥ 70% or ≥ 0.1 in/h |
| Waves | 20% | 0.5–2 ft | ≥ 5 ft; period < 6 s adds a penalty |
| Wind | 15% | 4–12 mph, gusts < 18 | ≥ 25 mph or gusts ≥ 35; onshore (orientation ± 60°) adds 10 wave-penalty points |
| Air | 15% | apparent 78–90 °F | ≤ 65 °F or ≥ 103 °F |
| Sun | 10% | cloud 10–50% | 100% |
| Water | 10% | SST 78–86 °F | ≤ 68 °F |
| UV | 5% | ≤ 7 | ≥ 11 (UV mainly drives advice text) |

If marine data is missing, drop Waves and Water and re-normalise the remaining weights. Sea-surface temperature arrives in °C; convert to °F before the Water ramp.

Open question (from the real 2026-12-01 run): a calm, warm, overcast day scores 92 "great" because Sun weighs only 10%. Review the weight with real users.

## Confidence
Days 0–2 high, 3–4 medium, 5–7 low.

## Rules
- The scorer is a pure function with no I/O, clock or locale. Pass `now` and the time zone in.
- Every result has 2–3 plain-language `reasons` (worst factors first) and UV advice.
- Never output NaN; clamp to 0–100.
- No rip-current rating (D2). Comfort, not safety.
- Changing a threshold or weight: update the doc table, the fixtures and the tests in the same change. Mark design choices as heuristic.
