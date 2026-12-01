// Contracts for the scorer (docs/01-beach-day-scoring.md §1.5). Pure types, no I/O.
export type Beach = { id: string; name: string; lat: number; lon: number; facesDeg: number };

/** One forecast hour, local beach time ("YYYY-MM-DDTHH:MM", America/New_York). */
export type HourIn = {
  time: string;
  rainPct: number; rainIn: number; code: number; feelsF: number; airF: number;
  windMph: number; gustMph: number; windFromDeg: number; cloudPct: number; uv: number;
  /** Undefined beyond the marine horizon (8 days) or when marine data is missing. */
  waveFt?: number; wavePeriodS?: number; sstF?: number;
};

export type DayIn = { date: string; sunrise: string; sunset: string; uvMax: number; hours: HourIn[] };

export type Factor = "rain" | "waves" | "wind" | "air" | "sun" | "water" | "uv";
export type Verdict = "great" | "good" | "fair" | "poor" | "no-go";

export type HourResult = {
  time: string; score: number; gated: string | null; sub: Partial<Record<Factor, number>>;
  airF: number; feelsF: number; rainPct: number; windMph: number; gustMph: number; uv: number; cloudPct: number;
  waveFt: number | null; sstF: number | null; code: number;
};

export type DayResult = {
  date: string;
  verdict: Verdict;
  score: number;
  bestWindow: { start: string; end: string } | null;
  reasons: string[];
  uvMax: number; uvAdvice: string;
  waveFtMax: number | null;
  waterTempF: number | null;
  confidence: "high" | "medium" | "low";
  dailyAverage: number;
  /** True when the beach window has fewer than 3 forecast hours: verdict is "no-go" with no best window, but it is missing data, not bad weather. Omitted otherwise. */
  insufficientData?: boolean;
  hours: HourResult[];
};
