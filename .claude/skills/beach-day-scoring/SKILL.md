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
3. Hour score = weighted mean, then limited by the comfort caps (below).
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

## Comfort caps (heuristic; docs/01 "Comfort caps", `src/scoring/score.ts`)
A weighted mean lets one bad factor hide behind good ones, so the lower of two caps limits each hour. Weights stay as above.
| Cap | Rule | Effect |
|---|---|---|
| Worst core factor | `49 + 51 × min(rain, waves, wind, air) / 100` | Any of the four at its zero point holds the hour at 49 or less ("poor"). |
| Sun | `60 + 40 × sun / 100` | Fully overcast cannot beat 60 ("fair"); "great" needs cloud ≲ 72%; cloud ≤ 50% is uncapped. |

Comfort limits only, not a rip-current proxy (D2). Real 2026-12-01 South Beach day: 80 "good", best window 09:00–12:00 (it was 92 "great" before the caps).

**NaN-skip rule:** a factor whose input is missing or not finite is skipped and the weights re-normalise; it is never scored as the worst case. If no factor remains, the hour scores 0.

## Confidence
Days 0–2 high, 3–4 medium, 5–7 low.

## Rules
- The scorer is a pure function with no I/O, clock or locale. Pass `now` and the time zone in.
- Every result has 1–3 plain-language `reasons` (gates first, then factors below 70, worst first) and UV advice. A calm day gets exactly one: "Calm, warm and mostly dry". UI code must not assume 2 or 3.
- `dailyAverage` = mean hour score over the beach window (0 if no hours); the verdict still uses the best 3-hour block.
- `insufficientData?: true` only when fewer than 3 hours fall in the beach window: then verdict "no-go", score 0, `bestWindow` null, reasons ["Not enough forecast hours"]. The UI shows missing data, not bad weather. An all-gated day is a real no-go and leaves it unset.
- Never output NaN; clamp to 0–100. Reason wording lives in `src/scoring/score.ts` and docs/01 §1.5 (e.g. "Mostly cloudy, less sun", "Water temperature unavailable", "Very strong sun: use sunscreen").
- No rip-current rating (D2). Comfort, not safety.
- Changing a threshold or weight: update the doc table, the fixtures and the tests in the same change. Mark design choices as heuristic.
