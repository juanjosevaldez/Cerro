// The DayResult contract between src/scoring and src/ui (docs/01 §1.5), with a runtime guard
// so a contract break fails loudly in tests instead of rendering "NaN" on a phone.
export type Verdict = "great" | "good" | "fair" | "poor" | "no-go";
export type DayResult = {
  date: string;                                   // YYYY-MM-DD, America/New_York
  verdict: Verdict;
  score: number;                                  // 0-100 integer
  bestWindow: { start: string; end: string } | null;
  reasons: string[];                              // 1-3 plain-language strings
  uvMax: number; uvAdvice: string;
  waveFtMax: number | null; waterTempF: number | null;
  confidence: "high" | "medium" | "low";
};

const VERDICTS = new Set(["great", "good", "fair", "poor", "no-go"]);
export function assertDayResult(x: any): asserts x is DayResult {
  const fail = (m: string) => { throw new TypeError(`DayResult.${m}`); };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x?.date)) fail("date");
  if (!VERDICTS.has(x.verdict)) fail("verdict");
  if (!Number.isInteger(x.score) || x.score < 0 || x.score > 100) fail("score");
  if (x.verdict === "no-go" ? x.score !== 0 : x.score === 0) fail("score/verdict mismatch");
  if (x.bestWindow !== null && !/^\d{2}:\d{2}$/.test(x.bestWindow?.start ?? "")) fail("bestWindow");
  if (!Array.isArray(x.reasons) || x.reasons.length < 1 || x.reasons.length > 3) fail("reasons");
  if (!Number.isFinite(x.uvMax) || typeof x.uvAdvice !== "string") fail("uv");
  for (const k of ["waveFtMax", "waterTempF"]) if (x[k] !== null && !Number.isFinite(x[k])) fail(k);
  if (!["high", "medium", "low"].includes(x.confidence)) fail("confidence");
}
