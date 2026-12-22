import type { Rng } from "../../../lib/rng.js";
import type { Clock } from "../../../lib/clock.js";

export type Suite = { flakeRates: number[] };

/** 500 tests, 50 of them flaky at 2%: an average flake rate of 0.2%. */
export function makeSuite(rng: Rng, tests = 500, flaky = 50, rate = 0.02): Suite {
  const flakeRates = Array.from({ length: tests }, () => 0);
  let placed = 0;
  while (placed < flaky) {
    const i = rng.int(0, tests - 1);
    if (flakeRates[i] === 0) {
      flakeRates[i] = rate;
      placed++;
    }
  }
  return { flakeRates };
}

export type Gate = { retries: number; quarantined: Set<number> };

/** A run is red if any non-quarantined test fails every attempt; `brokenTest` fails deterministically. */
export function runIsRed(rng: Rng, suite: Suite, gate: Gate, brokenTest: number | null = null): boolean {
  let red = false;
  suite.flakeRates.forEach((rate, i) => {
    let failedAll = true;
    for (let a = 0; a <= gate.retries && failedAll; a++) failedAll = i === brokenTest || rng.next() < rate;
    if (failedAll && !gate.quarantined.has(i)) red = true;
  });
  return red;
}

/** Quarantine every test that failed at least once in `runs` historical runs. */
export function detectFlaky(rng: Rng, suite: Suite, runs: number): Set<number> {
  const seen = new Set<number>();
  for (let r = 0; r < runs; r++) suite.flakeRates.forEach((rate, i) => rng.next() < rate && seen.add(i));
  return seen;
}

export function evaluateGate(rng: Rng, suite: Suite, gate: Gate, runs: number) {
  let falseRed = 0;
  let caught = 0;
  for (let r = 0; r < runs; r++) {
    if (runIsRed(rng, suite, gate)) falseRed++;
    if (runIsRed(rng, suite, gate, rng.int(0, suite.flakeRates.length - 1))) caught++;
  }
  return { falseRedRate: falseRed / runs, bugsCaught: caught / runs };
}

export const testDurations = (rng: Rng, tests = 500) =>
  Array.from({ length: tests }, () => Math.round(200 * Math.exp(2 * rng.next() * rng.next() * 3)));

export function roundRobin(durations: number[], workers: number): number[] {
  const load = Array.from({ length: workers }, () => 0);
  durations.forEach((d, i) => (load[i % workers]! += d));
  return load;
}

/** Each test goes to the currently least-loaded worker, in the given order. */
export function greedy(durations: number[], workers: number): number[] {
  const load = Array.from({ length: workers }, () => 0);
  for (const d of durations) {
    const i = load.indexOf(Math.min(...load));
    load[i]! += d;
  }
  return load;
}

export function lpt(durations: number[], workers: number): number[][] {
  const shards: number[][] = Array.from({ length: workers }, () => []);
  const load = Array.from({ length: workers }, () => 0);
  const order = durations.map((_, i) => i).sort((a, b) => durations[b]! - durations[a]! || a - b);
  for (const t of order) {
    const w = load.indexOf(Math.min(...load));
    shards[w]!.push(t);
    load[w]! += durations[t]!;
  }
  return shards.map((s) => s.sort((a, b) => a - b));
}

export function createQuarantine(o: { clock: Clock; threshold: number; windowMs: number; expiresMs: number }) {
  const flakes = new Map<string, number[]>();
  const until = new Map<string, number>();
  const isQuarantined = (name: string) => (until.get(name) ?? -1) > o.clock.now();
  return {
    recordFlake(name: string) {
      const now = o.clock.now();
      const recent = (flakes.get(name) ?? []).filter((t) => t > now - o.windowMs);
      recent.push(now);
      flakes.set(name, recent);
      if (recent.length >= o.threshold) {
        until.set(name, now + o.expiresMs);
        flakes.set(name, []);
      }
    },
    isQuarantined,
    blocking: (names: string[]) => names.filter((n) => !isQuarantined(n)),
    expired: () => [...until].filter(([, t]) => t <= o.clock.now()).map(([n]) => n).sort(),
  };
}


export const RACE_FAIL_RATE = 0.2;

export const RACE_GATES = [
  { how: "every failure blocks", retries: 0, report: false },
  { how: "retry a failing test once", retries: 1, report: false },
  { how: "retry a failing test up to twice", retries: 2, report: false },
  { how: "retry once, report pass-on-retry as a flake", retries: 1, report: true },
  { how: "retry up to twice, report pass-on-retry", retries: 2, report: true },
] as const;
export type RaceGate = (typeof RACE_GATES)[number];

/** Each attempt fails independently; a pass on retry is silent unless reported. */
export function intermittentBug(gate: RaceGate, failRate = RACE_FAIL_RATE) {
  const blocked = failRate ** (gate.retries + 1);
  const reported = gate.report ? failRate - blocked : 0;
  return { blocked, reported, runsUntilHeard: 1 / (blocked + reported) };
}
