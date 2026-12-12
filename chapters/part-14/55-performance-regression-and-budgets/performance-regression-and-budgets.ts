import type { Rng } from "../../../lib/rng.js";

export function gaussian(rng: Rng): number {
  const u = Math.max(rng.next(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng.next());
}

/** One benchmark run: 4% noise, and 5% of runs hit a slow outlier (GC, a noisy neighbour). */
export const measure = (rng: Rng, trueMs: number) => {
  const outlier = rng.next() < 0.05 ? 1 + 0.2 + 0.3 * rng.next() : 1;
  return trueMs * (1 + 0.04 * gaussian(rng)) * outlier;
};

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export const mad = (xs: number[]) => {
  const m = median(xs);
  return median(xs.map((x) => Math.abs(x - m)));
};

export type Detector = { name: string; runs: number; alarm: (candidate: number[], history: number[]) => boolean };

/** Median of n runs against the history median plus 3 robust standard errors (MAD × 1.4826 / √n). */
export function robust(runs: number): Detector {
  return {
    name: `median of ${runs}, alarm above 3 MADs`,
    runs,
    alarm: (c, h) => median(c) > median(h) + (3 * 1.4826 * mad(h)) / Math.sqrt(runs),
  };
}

export const DETECTORS: Detector[] = [
  { name: "1 run, alarm above +3%", runs: 1, alarm: (c, h) => c[0]! > median(h) * 1.03 },
  { name: "mean of 5, alarm above +3%", runs: 5, alarm: (c, h) => c.reduce((a, b) => a + b, 0) / 5 > median(h) * 1.03 },
  robust(5),
  robust(15),
];

export function evaluate(rng: Rng, detector: Detector, trials: number, regression: number, baseMs = 1_000) {
  let alarms = 0;
  for (let t = 0; t < trials; t++) {
    const history = Array.from({ length: 30 }, () => measure(rng, baseMs));
    const candidate = Array.from({ length: detector.runs }, () => measure(rng, baseMs * (1 + regression)));
    if (detector.alarm(candidate, history)) alarms++;
  }
  return alarms / trials;
}

export function cusum(series: number[], o: { target: number; slack: number; threshold: number }): number | null {
  let s = 0;
  for (let i = 0; i < series.length; i++) {
    s = Math.max(0, s + series[i]! - o.target - o.slack);
    if (s > o.threshold) return i;
  }
  return null;
}

export function checkBudgets(
  routes: Record<string, string[]>,
  before: Record<string, number>,
  after: Record<string, number>,
  budgets: Record<string, number>,
) {
  return Object.entries(routes).map(([route, chunks]) => {
    const kb = chunks.reduce((sum, c) => sum + after[c]!, 0);
    const grewMost = chunks.reduce((best, c) =>
      after[c]! - (before[c] ?? 0) > after[best]! - (before[best] ?? 0) ? c : best,
    );
    return { route, kb, budget: budgets[route]!, over: kb > budgets[route]!, grewMost };
  });
}
