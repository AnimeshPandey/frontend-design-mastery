import type { Rng } from "../../../lib/rng.js";

// Examples are easy (97% pass) 70% of the time, middling (50%) 20%, hard (10%) 10%.
const difficulty = (rng: Rng) => {
  const r = rng.next();
  return r < 0.7 ? 0.97 : r < 0.9 ? 0.5 : 0.1;
};

export type Change = { delta: number };

// Half of the proposed prompt changes help by 3 points, 30% hurt by 3, 20% change nothing.
export function changes(rng: Rng, n: number): Change[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return { delta: r < 0.5 ? 0.03 : r < 0.8 ? -0.03 : 0 };
  });
}

export const GATE = [
  { how: "look at 10 examples; ship if no fewer pass", n: 10, rule: "noWorse" },
  { how: "50 examples; ship if more pass", n: 50, rule: "more" },
  { how: "400 examples; ship if more pass", n: 400, rule: "more" },
  { how: "400 examples; ship if the 95% interval of the paired difference is above zero", n: 400, rule: "interval" },
] as const;
export type Gate = (typeof GATE)[number];

export function evaluate(rng: Rng, cs: Change[], g: Gate) {
  let worseShipped = 0;
  let worse = 0;
  let betterShipped = 0;
  let better = 0;
  for (const c of cs) {
    let b = 0;
    let d = 0;
    let oldPass = 0;
    let newPass = 0;
    for (let i = 0; i < g.n; i++) {
      const p = difficulty(rng);
      const o = rng.next() < p;
      const nw = rng.next() < Math.min(1, Math.max(0, p + c.delta));
      if (o) oldPass++;
      if (nw) newPass++;
      if (o && !nw) b++;
      if (!o && nw) d++;
    }
    const diff = (d - b) / g.n;
    const se = Math.sqrt(Math.max(0, b + d - (d - b) ** 2 / g.n)) / g.n;
    const ship = g.rule === "noWorse" ? newPass >= oldPass : g.rule === "more" ? newPass > oldPass : diff - 1.96 * se > 0;
    if (c.delta < 0) {
      worse++;
      if (ship) worseShipped++;
    }
    if (c.delta > 0) {
      better++;
      if (ship) betterShipped++;
    }
  }
  return { worseShipped, worse, betterShipped, better, judgeCalls: g.n * 2 };
}

// 1,000 outputs; people fail 15% of them.
export function outputs(rng: Rng, n: number): boolean[] {
  return Array.from({ length: n }, () => rng.next() >= 0.15);
}

export const JUDGE = [
  { how: "a generic \"is this answer good?\" judge", catches: 0.35, passes: 0.95 },
  { how: "the team's written criteria", catches: 0.6, passes: 0.95 },
  { how: "criteria plus labelled passes and failures", catches: 0.8, passes: 0.96 },
  { how: "the same, one pass/fail criterion per call", catches: 0.88, passes: 0.97 },
] as const;
export type Judge = { how: string; catches: number; passes: number };

export function judge(rng: Rng, human: boolean[], j: Judge) {
  let agree = 0;
  let hp = 0;
  let jp = 0;
  let missed = 0;
  for (const h of human) {
    const v = h ? rng.next() < j.passes : rng.next() >= j.catches;
    if (v === h) agree++;
    if (h) hp++;
    if (v) jp++;
    if (!h && v) missed++;
  }
  const n = human.length;
  const po = agree / n;
  const pe = (hp / n) * (jp / n) + (1 - hp / n) * (1 - jp / n);
  return { agreement: po, kappa: (po - pe) / (1 - pe), missedPer100: (missed / (n - hp)) * 100 };
}

export type Release = { regression: boolean; slice: number; model: boolean };

// 50 prompt releases and 4 provider model updates a year; 20% of releases and 30% of model updates hurt one slice of 5-20% of traffic.
export function releases(rng: Rng): Release[] {
  return Array.from({ length: 54 }, (_, i) => {
    const model = i >= 50;
    return { model, regression: rng.next() < (model ? 0.3 : 0.2), slice: rng.int(5, 20) / 100 };
  });
}

export const SESSIONS_PER_HOUR = 10_000;
export const CANARY = 0.05;
export const CANARY_HOURS = 24;

export const ROLLOUT = [
  { how: "edit prompts in production; call a model alias that moves", evaluated: false, pinned: false, canary: false, sliced: false },
  { how: "evaluate; pinned model; switch everyone at once", evaluated: true, pinned: true, canary: false, sliced: false },
  { how: "evaluate; pinned model; 5% for a day, watching the overall metric", evaluated: true, pinned: true, canary: true, sliced: false },
  { how: "evaluate; pinned model; 5% for a day, watching each slice, rolling back on a drop", evaluated: true, pinned: true, canary: true, sliced: true },
] as const;
export type Rollout = (typeof ROLLOUT)[number];

// ponytail: an overall metric needs 7 hours divided by the slice's share to notice; per-slice metrics need 6 hours.
export function rollout(rng: Rng, rs: Release[], r: Rollout) {
  let skipped = 0;
  let reached = 0;
  let hit = 0;
  const hours: number[] = [];
  for (const x of rs) {
    const evaluated = r.evaluated && (!x.model || r.pinned);
    if (!evaluated) skipped++;
    const caught = evaluated && rng.next() < 0.6;
    if (!x.regression || caught) continue;
    reached++;
    const detect = r.sliced ? 6 : Math.ceil(7 / x.slice);
    hours.push(detect);
    const rate = SESSIONS_PER_HOUR * x.slice;
    if (!r.canary || (x.model && !r.pinned)) hit += rate * detect;
    else if (detect <= CANARY_HOURS) hit += rate * CANARY * detect;
    else hit += rate * (CANARY * CANARY_HOURS + (detect - CANARY_HOURS));
  }
  hours.sort((a, b) => a - b);
  return { skipped, reached, hit, medianHours: hours[Math.floor(hours.length / 2)] ?? 0 };
}

const paired = (old: boolean[], now: boolean[], z: number) => {
  let worse = 0;
  let better = 0;
  for (let i = 0; i < old.length; i++) {
    if (old[i] && !now[i]) worse++;
    if (!old[i] && now[i]) better++;
  }
  const n = old.length;
  const diff = (better - worse) / n;
  const se = Math.sqrt(Math.max(0, worse + better - (better - worse) ** 2 / n)) / n;
  return { n, diff, low: diff - z * se, high: diff + z * se };
};

export function gate(old: boolean[], now: boolean[], { z = 1.96, margin = 0, slices, minSlice = 30 }: { z?: number; margin?: number; slices?: string[]; minSlice?: number } = {}) {
  if (!old.length || old.length !== now.length || (slices && slices.length !== old.length)) throw new RangeError("old, new and slices must be non-empty and the same length");
  const all = paired(old, now, z);
  if (all.high < 0) return { ...all, decision: "reject" as const };
  if (slices) {
    for (const s of [...new Set(slices)].sort()) {
      const idx = slices.flatMap((x, i) => (x === s ? [i] : []));
      if (idx.length < minSlice) continue;
      if (paired(idx.map((i) => old[i]!), idx.map((i) => now[i]!), z).high < 0) return { ...all, decision: "reject" as const, failingSlice: s };
    }
  }
  return { ...all, decision: all.low > -margin ? ("ship" as const) : ("hold" as const) };
}

export function judgeAgreement(human: (string | null)[], judge: (string | null)[]) {
  if (human.length !== judge.length) throw new RangeError("human and judge labels must be the same length");
  const pairs = human.flatMap((h, i) => (h === null || judge[i] === null || judge[i] === undefined ? [] : [[h, judge[i]!] as const]));
  const n = pairs.length;
  if (!n) throw new RangeError("no pair has both labels");
  const labels = [...new Set(pairs.flat())].sort();
  const confusion = Object.fromEntries(labels.map((h) => [h, Object.fromEntries(labels.map((j) => [j, 0]))])) as Record<string, Record<string, number>>;
  for (const [h, j] of pairs) confusion[h]![j]!++;
  const agreement = labels.reduce((s, k) => s + confusion[k]![k]!, 0) / n;
  const pe = labels.reduce((s, k) => s + (labels.reduce((a, j) => a + confusion[k]![j]!, 0) / n) * (labels.reduce((a, h) => a + confusion[h]![k]!, 0) / n), 0);
  const kappa = pe === 1 ? 1 : (agreement - pe) / (1 - pe);
  return { n, skipped: human.length - n, agreement, kappa, confusion };
}
