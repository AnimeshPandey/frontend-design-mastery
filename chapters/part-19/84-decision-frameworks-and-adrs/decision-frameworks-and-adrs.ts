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

export function rankStability(m: Matrix, w: number[], o: { samples: number; spread: number }, rng: Rng) {
  const wins: Record<string, number> = Object.fromEntries(m.options.map((x) => [x, 0]));
  for (let i = 0; i < o.samples; i++) {
    const raw = w.map((x) => Math.max(0, x + (2 * rng.next() - 1) * o.spread));
    const sum = raw.reduce((a, b) => a + b, 0) || 1;
    wins[winner(m, raw.map((x) => x / sum))]!++;
  }
  for (const k of Object.keys(wins)) wins[k] = wins[k]! / o.samples;
  return wins;
}

const SECTIONS = ["Context", "Options considered", "Decision", "Consequences", "Fitness function", "Revisit when"];

export function lintAdr(md: string): string[] {
  const problems: string[] = [];
  const status = /^- \*\*Status:\*\* (.+)$/m.exec(md)?.[1]?.trim() ?? "";
  if (!/^(proposed|accepted|superseded by ADR \d{4})$/.test(status)) problems.push("status");
  const date = /^- \*\*Date:\*\* (\d{4})-(\d{2})-(\d{2})$/m.exec(md);
  const [y, mo, d] = date ? [Number(date[1]), Number(date[2]), Number(date[3])] : [0, 0, 0];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1] ?? 0;
  if (!date || d < 1 || d > days) problems.push("date");
  const body = (name: string) => {
    const parts = md.split(/^## /m);
    const part = parts.find((p) => p.startsWith(`${name}\n`));
    return part === undefined ? null : part.slice(name.length + 1);
  };
  for (const s of SECTIONS) if (body(s) === null) problems.push(`section: ${s}`);
  const options = body("Options considered");
  if (options !== null) {
    const rows = options
      .split("\n")
      .filter((l) => l.startsWith("|") && !/^\|\s*-/.test(l))
      .slice(1)
      .map((l) => l.split("|")[1]!.trim());
    if (rows.length < 2) problems.push("options: fewer than two");
    if (!rows.some((r) => /^keep\b/i.test(r))) problems.push("options: no keep-current option");
  }
  const context = body("Context");
  if (context !== null && !/\d/.test(context)) problems.push("context: no numbers");
  const revisit = body("Revisit when");
  if (revisit !== null && !revisit.trim()) problems.push("revisit: empty");
  return problems;
}
