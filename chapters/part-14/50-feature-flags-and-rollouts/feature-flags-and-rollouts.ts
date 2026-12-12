import type { Rng } from "../../../lib/rng.js";

export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** 0..9999: the same user and flag always land in the same bucket, on server and client. */
export const bucket = (flag: string, user: string) => fnv1a(`${flag}:${user}`) % 10_000;

export type Arm = { name: string; weight: number };

export function variant(flag: string, user: string, arms: Arm[]): string {
  const total = arms.reduce((s, a) => s + a.weight, 0);
  let point = (bucket(flag, user) / 10_000) * total;
  for (const a of arms) {
    if (point < a.weight) return a.name;
    point -= a.weight;
  }
  return arms.at(-1)!.name;
}

export const inRollout = (flag: string, user: string, percent: number) => bucket(flag, user) < percent * 100;

export function assignmentReport(users: string[], flag: string, arms: Arm[], evaluations: number, rng: Rng) {
  const counts = new Map(arms.map((a) => [a.name, 0]));
  let hashFlips = 0;
  let randomFlips = 0;
  const pickRandom = () => variant(flag, String(rng.next()), arms);
  users.forEach((u, i) => {
    const first = variant(flag, u, arms);
    counts.set(first, counts.get(first)! + 1);
    if (i < 1000) {
      const firstRandom = pickRandom();
      for (let e = 1; e < evaluations; e++) {
        if (variant(flag, u, arms) !== first) hashFlips++;
        if (pickRandom() !== firstRandom) randomFlips++;
      }
    }
  });
  const total = arms.reduce((s, a) => s + a.weight, 0);
  const shares = arms.map((a) => ({
    arm: a.name,
    target: (100 * a.weight) / total,
    actual: (100 * counts.get(a.name)!) / users.length,
  }));
  return { shares, hashFlips, randomFlips };
}

export type Ramp = { stages: number[]; usersPerStageCheck: number; baselineErrorRate: number; gate: number };

export function rollout(users: string[], flag: string, ramp: Ramp, buildErrorRate: number, rng: Rng) {
  const exposed = new Set<string>();
  for (const percent of ramp.stages) {
    let errors = 0;
    let sessions = 0;
    for (const u of users) {
      if (!inRollout(flag, u, percent)) continue;
      exposed.add(u);
      sessions++;
      if (rng.next() < buildErrorRate) errors++;
    }
    const rate = errors / Math.max(1, sessions);
    if (sessions >= ramp.usersPerStageCheck && rate > ramp.baselineErrorRate + ramp.gate) {
      return { exposed: exposed.size, haltedAt: percent, observedErrorRate: rate };
    }
  }
  return { exposed: exposed.size, haltedAt: null, observedErrorRate: null };
}
