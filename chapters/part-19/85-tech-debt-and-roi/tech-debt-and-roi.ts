import type { Rng } from "../../../lib/rng.js";

export type Initiative = { name: string; kind: "product" | "debt"; points: number; value: number };

export const wsjf = (i: Initiative) => i.value / i.points;

export function greedy(items: Initiative[], capacity: number) {
  let left = capacity;
  const chosen = [...items]
    .sort((a, b) => wsjf(b) - wsjf(a))
    .filter((i) => {
      if (i.points > left) return false;
      left -= i.points;
      return true;
    });
  return { chosen: items.filter((i) => chosen.includes(i)), value: chosen.reduce((a, i) => a + i.value, 0) };
}

export function optimum(items: Initiative[], capacity: number) {
  if (items.length > 30) throw new RangeError("optimum searches every subset; use at most 30 items");
  let best = { mask: 0, value: 0, points: 0 };
  for (let mask = 0; mask < 1 << items.length; mask++) {
    let points = 0;
    let value = 0;
    items.forEach((i, k) => {
      if (mask & (1 << k)) {
        points += i.points;
        value += i.value;
      }
    });
    if (points <= capacity && (value > best.value || (value === best.value && points < best.points))) best = { mask, value, points };
  }
  return { chosen: items.filter((_, k) => best.mask & (1 << k)), value: best.value };
}

export type BuildCase = {
  engineers: number;
  runsPerDay: number;
  minutesBefore: number;
  minutesAfter: number;
  waitShare: number;
  hourlyCost: number;
  investment: number;
  weeklyRunCost: number;
  rampWeeks: number;
};

export const weeklySaving = (b: BuildCase) => b.engineers * b.runsPerDay * 5 * ((b.minutesBefore - b.minutesAfter) / 60) * b.waitShare * b.hourlyCost;

export function payback(b: BuildCase, horizon = 104) {
  let cumulative = -b.investment;
  const timeline: number[] = [];
  let week: number | null = null;
  for (let w = 1; w <= horizon; w++) {
    cumulative += weeklySaving(b) * Math.min(1, w / b.rampWeeks) - b.weeklyRunCost;
    timeline.push(cumulative);
    if (week === null && cumulative >= 0) week = w;
  }
  return { week, timeline };
}

export function randomItems(rng: Rng, n: number): Initiative[] {
  return Array.from({ length: n }, (_, k) => ({ name: `item ${k + 1}`, kind: rng.next() < 0.5 ? "debt" : "product", points: rng.int(1, 12), value: rng.int(1, 100) }));
}
