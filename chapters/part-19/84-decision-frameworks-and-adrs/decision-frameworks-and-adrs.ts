import type { Rng } from "../../../lib/rng.js";

export type Matrix = { options: string[]; criteria: string[]; scores: number[][] };

export const totals = (m: Matrix, w: number[]) => m.scores.map((row) => row.reduce((a, s, j) => a + s * w[j]!, 0));

export function winner(m: Matrix, w: number[]): string {
  const t = totals(m, w);
  let best = 0;
  for (let i = 1; i < t.length; i++) if (t[i]! > t[best]! + 1e-12) best = i;
  return m.options[best]!;
}

export function reweight(w: number[], j: number, delta: number): number[] {
  const rest = 1 - w[j]!;
  return w.map((x, k) => (k === j ? x + delta : rest === 0 ? 0 : (x * (rest - delta)) / rest));
}

export function flipPoint(m: Matrix, w: number[], j: number): { delta: number; to: string } | null {
  const a = m.options.indexOf(winner(m, w));
  const rest = 1 - w[j]!;
  const line = (i: number) => {
    const others = m.scores[i]!.reduce((s, x, k) => (k === j ? s : s + x * w[k]!), 0);
    return { at0: totals(m, w)[i]!, slope: m.scores[i]![j]! - others / rest };
  };
  const top = line(a);
  let best: { delta: number; to: string } | null = null;
  let bestSlope = 0;
  m.options.forEach((name, b) => {
    if (b === a) return;
    const l = line(b);
    if (l.slope === top.slope) return;
    const d = (top.at0 - l.at0) / (l.slope - top.slope);
    if (w[j]! + d < 0 || w[j]! + d > 1) return;
    const tie = best !== null && Math.abs(d - best.delta) < 1e-12;
    // Past a tied crossing, the steepest line in that direction wins.
    if (!best || (tie ? Math.sign(d) * l.slope > Math.sign(d) * bestSlope : Math.abs(d) < Math.abs(best.delta))) {
      best = { delta: d, to: name };
      bestSlope = l.slope;
    }
  });
  return best;
}

export type Decision = { name: string; undoWeeks: number; teams: number };

export const isOneWay = (d: Decision) => d.undoWeeks >= 2 || d.teams > 1;

export const REVIEW = { heavyHours: 16, lightHours: 1, heavyWaitDays: 7, wrongCallHeavy: 0.1, wrongCallLight: 0.3 };

export type Policy = "heavy review for every decision" | "light review for every decision" | "review depth by door type";

export function review(ds: Decision[], policy: Policy) {
  let hours = 0;
  let waitDays = 0;
  let reworkWeeks = 0;
  let underReviewed = 0;
  for (const d of ds) {
    const heavy = policy === "heavy review for every decision" || (policy === "review depth by door type" && isOneWay(d));
    hours += heavy ? REVIEW.heavyHours : REVIEW.lightHours;
    waitDays += heavy ? REVIEW.heavyWaitDays : 0;
    reworkWeeks += d.undoWeeks * (heavy ? REVIEW.wrongCallHeavy : REVIEW.wrongCallLight);
    if (!heavy && isOneWay(d)) underReviewed++;
  }
  return { hours, waitDays, reworkWeeks, underReviewed };
}

export function randomMatrix(rng: Rng, options: number, criteria: number): { m: Matrix; w: number[] } {
  const raw = Array.from({ length: criteria }, () => rng.next() + 0.05);
  const sum = raw.reduce((a, b) => a + b, 0);
  return {
    m: {
      options: Array.from({ length: options }, (_, i) => `option ${i + 1}`),
      criteria: Array.from({ length: criteria }, (_, j) => `criterion ${j + 1}`),
      scores: Array.from({ length: options }, () => Array.from({ length: criteria }, () => rng.int(1, 5))),
    },
    w: raw.map((x) => x / sum),
  };
}
