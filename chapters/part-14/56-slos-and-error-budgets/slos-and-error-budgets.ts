import type { Rng } from "../../../lib/rng.js";

export const MINUTES_28_DAYS = 28 * 24 * 60;

/** Per-minute page views with a slow interaction (INP above 200 ms); `badRate(minute)` sets the share. */
export function traffic(rng: Rng, perMinute: number, badRate: (minute: number) => number) {
  const bad = new Uint32Array(MINUTES_28_DAYS + 1);
  const total = new Uint32Array(MINUTES_28_DAYS + 1);
  for (let m = 0; m < MINUTES_28_DAYS; m++) {
    const rate = badRate(m);
    let b = 0;
    for (let v = 0; v < perMinute; v++) if (rng.next() < rate) b++;
    bad[m + 1] = bad[m]! + b;
    total[m + 1] = total[m]! + perMinute;
  }
  return { bad, total };
}

export type Traffic = ReturnType<typeof traffic>;

/** How fast the budget burns over the `window` minutes ending at `minute`: 1 spends it exactly in 28 days. */
export function burnRate(t: Traffic, minute: number, window: number, budget: number) {
  const from = Math.max(0, minute + 1 - window);
  const total = t.total[minute + 1]! - t.total[from]!;
  return total === 0 ? 0 : (t.bad[minute + 1]! - t.bad[from]!) / total / budget;
}

export type Rule = { name: string; long: number; short: number; burn: number };

export const RULES: Rule[] = [
  { name: "fast burn (page)", long: 60, short: 5, burn: 14.4 },
  { name: "medium burn (page)", long: 360, short: 30, burn: 6 },
  { name: "slow burn (ticket)", long: 3 * 1440, short: 360, burn: 1 },
];

export const fires = (t: Traffic, m: number, r: Rule, budget: number) =>
  burnRate(t, m, r.long, budget) > r.burn && burnRate(t, m, r.short, budget) > r.burn;

/** First minute at or after `from` where the rule fires, or null. */
export function firstFire(t: Traffic, rule: Rule, budget: number, from = 0) {
  for (let m = from; m < MINUTES_28_DAYS; m++) if (fires(t, m, rule, budget)) return m;
  return null;
}

/** Number of separate alerts a naive "bad share over the last 5 minutes above the SLO gap" rule raises. */
export function naiveAlerts(t: Traffic, budget: number) {
  let alerts = 0;
  let firing = false;
  for (let m = 0; m < MINUTES_28_DAYS; m++) {
    const now = burnRate(t, m, 5, budget) > 1;
    if (now && !firing) alerts++;
    firing = now;
  }
  return alerts;
}

export const budgetSpent = (t: Traffic, upTo: number, budget: number) =>
  t.bad[upTo + 1]! / (budget * t.total[MINUTES_28_DAYS]!);

export function createBurnRateAlert(o: { budget: number; rules: Rule[] }) {
  const bad: number[] = [];
  const total: number[] = [];
  const rate = (window: number) => {
    const b = bad.slice(-window).reduce((s, x) => s + x, 0);
    const n = total.slice(-window).reduce((s, x) => s + x, 0);
    return n === 0 ? 0 : b / n / o.budget;
  };
  return {
    minute(badCount: number, totalCount: number): string[] {
      bad.push(badCount);
      total.push(totalCount);
      return o.rules.filter((r) => rate(r.long) > r.burn && rate(r.short) > r.burn).map((r) => r.name);
    },
  };
}

export function sliFromEvents(
  events: { id: string; view: string; metric: string; value: number }[],
  o: { metric: string; goodAtMost: number },
) {
  const seen = new Set<string>();
  const worst = new Map<string, number>();
  for (const e of events) {
    if (e.metric !== o.metric || seen.has(e.id)) continue;
    seen.add(e.id);
    worst.set(e.view, Math.max(worst.get(e.view) ?? -Infinity, e.value));
  }
  const total = worst.size;
  const good = [...worst.values()].filter((v) => v <= o.goodAtMost).length;
  return { good, total, ratio: total === 0 ? 1 : good / total };
}


export const WINDOW_CHOICES = [
  { how: "1 h window only, burn over 14.4", long: 60, short: 60, burn: 14.4 },
  { how: "1 h and 5 min windows (fast burn)", long: 60, short: 5, burn: 14.4 },
  { how: "6 h window only, burn over 6", long: 360, short: 360, burn: 6 },
  { how: "6 h and 30 min windows (medium burn)", long: 360, short: 30, burn: 6 },
  { how: "3-day window only, burn over 1", long: 3 * 1440, short: 3 * 1440, burn: 1 },
  { how: "3 days and 6 h windows (slow burn)", long: 3 * 1440, short: 360, burn: 1 },
] as const;
export type WindowChoice = (typeof WINDOW_CHOICES)[number];

/** Minutes from `start` to the first alert, and from `fixedAt` until the alert clears; null if it never fires. */
export function alertSpan(t: Traffic, c: WindowChoice, budget: number, start: number, fixedAt: number) {
  const rule = { ...c, name: c.how };
  let m = start;
  while (m < MINUTES_28_DAYS && !fires(t, m, rule, budget)) m++;
  if (m === MINUTES_28_DAYS) return null;
  const first = m;
  for (m = Math.max(m, fixedAt); m < MINUTES_28_DAYS && fires(t, m, rule, budget); m++);
  return { toAlert: first - start, afterFix: m - fixedAt };
}
