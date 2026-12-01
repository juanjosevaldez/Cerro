// Example 1: hour scoring — gates win over everything; ramps behave at their edges.
import assert from "node:assert/strict";
import { scoreHour, rampDown, band, isOnshore, verdictFor } from "./scoring.ts";

const beach = { facesDeg: 90 };   // Atlantic beach facing east
const ideal = { time: "2026-07-04T10:00", rainPct: 5, rainIn: 0, code: 1, feelsF: 86, windMph: 8, gustMph: 12,
  windFromDeg: 270, cloudPct: 30, uv: 6, waveFt: 1, wavePeriodS: 8, sstF: 84 };

// Ramp edges
assert.equal(rampDown(10, 10, 70), 100);
assert.equal(rampDown(40, 10, 70), 50);
assert.equal(rampDown(70, 10, 70), 0);
assert.equal(band(84, 65, 78, 90, 103), 100);
assert.equal(band(96.5, 65, 78, 90, 103), 50);

// An ideal summer hour scores 100.
assert.equal(scoreHour(ideal, beach, false).score, 100);

// Thunderstorm code 95 -> gated even if everything else is perfect.
const storm = scoreHour({ ...ideal, code: 95 }, beach, false);
assert.equal(storm.score, 0);
assert.equal(storm.gated, "Thunderstorm");
// ...and the hour after a storm hour is gated too (NWS: wait 30 min after the last thunder).
assert.match(scoreHour(ideal, beach, true).gated!, /30 min/);

// Heat danger at 103 °F feels-like (NWS "Danger" band starts at 103).
assert.equal(scoreHour({ ...ideal, feelsF: 103 }, beach, false).gated, "Dangerous heat");
assert.equal(scoreHour({ ...ideal, feelsF: 102 }, beach, false).gated, null);

// Onshore vs offshore wind for an east-facing beach.
assert.equal(isOnshore(90, 90), true);    // wind from the east blows onto the beach
assert.equal(isOnshore(120, 90), true);
assert.equal(isOnshore(270, 90), false);  // from the west = offshore
const choppy = scoreHour({ ...ideal, waveFt: 3.5, wavePeriodS: 5, windMph: 18, windFromDeg: 80 }, beach, false);
assert.equal(choppy.sub.waves, 25);       // 50 for 3.5 ft, -15 chop, -10 onshore
assert.ok(choppy.score < 85);

// Missing marine data (beyond 8 days): weights re-normalise, no NaN.
const noMarine = scoreHour({ ...ideal, waveFt: undefined, sstF: undefined, wavePeriodS: undefined }, beach, false);
assert.equal(noMarine.score, 100);
assert.equal(noMarine.sub.waves, undefined);

assert.deepEqual([90, 75, 55, 10, 0].map(verdictFor), ["great", "good", "fair", "poor", "no-go"]);
console.log("ok: gates, ramps, onshore wind, missing marine data");
