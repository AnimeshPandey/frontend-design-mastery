import type { Rng } from "../../../lib/rng.js";

export type Task = { typeError: boolean; logicBug: boolean; covered: boolean; style: boolean; boundary: boolean };

// An agent's first draft: 30% type errors, 20% logic bugs (70% caught by a related test), 25% style slips, 10% boundary breaks.
export function tasks(rng: Rng, n: number): Task[] {
  return Array.from({ length: n }, () => ({
    typeError: rng.next() < 0.3,
    logicBug: rng.next() < 0.2,
    covered: rng.next() < 0.7,
    style: rng.next() < 0.25,
    boundary: rng.next() < 0.1,
  }));
}

export const CHECKS = [
  { how: "nothing the agent can run; CI runs after the PR opens", minutes: 0, types: false, lint: false, tests: false, boundaries: false },
  { how: "the full suite, 18 min, cut off by a 10 min command limit", minutes: 10, types: false, lint: false, tests: false, boundaries: false },
  { how: "changed-file checks: incremental tsc, lint, related tests (40 s)", minutes: 40 / 60, types: true, lint: true, tests: true, boundaries: false },
  { how: "the same, plus import boundary rules in lint", minutes: 40 / 60, types: true, lint: true, tests: true, boundaries: true },
] as const;
export type Checks = (typeof CHECKS)[number];

// A check that finds something costs a second round after the fix.
export function checks(ts: Task[], c: Checks) {
  let typeErrors = 0;
  let logic = 0;
  let other = 0;
  let minutes = 0;
  for (const t of ts) {
    if (t.typeError && !c.types) typeErrors++;
    if (t.logicBug && !(c.tests && t.covered)) logic++;
    if (t.style && !c.lint) other++;
    if (t.boundary && !c.boundaries) other++;
    const found = (c.types && t.typeError) || (c.tests && t.logicBug && t.covered) || (c.lint && t.style) || (c.boundaries && t.boundary);
    minutes += c.minutes * (found ? 2 : 1);
  }
  const per1000 = (x: number) => (x / ts.length) * 1_000;
  return { typeErrors: per1000(typeErrors), logic: per1000(logic), other: per1000(other), minutes: minutes / ts.length };
}

export const TESTS = 40;
export const FLAKY_SHARE = 0.16;
export const FLAKE_RATE = 0.094;

export type Test = { flaky: boolean; known: boolean; r1: number; r2: number; r3: number };
export type TaskRun = { tests: Test[]; bug: boolean; race: boolean };

// 40 related tests per task; 16% have some flakiness and fail 9.4% of runs (1.5% of all runs);
// 80% of flaky tests are already known. 14% of tasks have a real bug, 2% a race that fails half the time.
export function testRuns(rng: Rng, n: number): TaskRun[] {
  return Array.from({ length: n }, () => ({
    tests: Array.from({ length: TESTS }, () => ({ flaky: rng.next() < FLAKY_SHARE, known: rng.next() < 0.8, r1: rng.next(), r2: rng.next(), r3: rng.next() })),
    bug: rng.next() < 0.14,
    race: rng.next() < 0.02,
  }));
}

export const FLAKY = [
  { how: "treat every red test as real", rerun: false, quarantine: false, confirm: false },
  { how: "re-run failing tests once", rerun: true, quarantine: false, confirm: false },
  { how: "quarantine known flaky tests: they report but do not block", rerun: false, quarantine: true, confirm: false },
  { how: "quarantine, but block if one fails 3 runs in a row; re-run the rest once", rerun: true, quarantine: true, confirm: true },
] as const;
export type Flaky = (typeof FLAKY)[number];

export function flaky(rs: TaskRun[], f: Flaky) {
  let chased = 0;
  let hidden = 0;
  let runs = 0;
  for (const r of rs) {
    let chase = false;
    r.tests.forEach((t, i) => {
      const real = (i === 0 && r.bug) || (i === 1 && r.race);
      const fails = (roll: number) => (t.flaky && roll < FLAKE_RATE) || (i === 0 && r.bug) || (i === 1 && r.race && roll < 0.5);
      const quarantined = f.quarantine && t.flaky && t.known;
      runs++;
      const failed = fails(t.r1);
      let blocks = failed && !quarantined;
      if (failed && quarantined && f.confirm) {
        runs += 2;
        blocks = fails(t.r2) && fails(t.r3);
      } else if (failed && !quarantined && f.rerun) {
        runs++;
        blocks = fails(t.r2);
      }
      if (real && !blocks) hidden++;
      if (!real && blocks) chase = true;
    });
    if (chase) chased++;
  }
  const per1000 = (x: number) => (x / rs.length) * 1_000;
  return { chased: per1000(chased), hidden: per1000(hidden), runs: runs / rs.length };
}

export type Convention = { legacy: number; lintable: boolean };

// 40 conventions: half settled, half mid-migration with 10-60% of the code still on the old pattern; 70% can be a lint rule.
export function conventions(rng: Rng): Convention[] {
  return Array.from({ length: 40 }, (_, i) => ({ legacy: i % 2 === 0 ? 0 : 0.1 + 0.5 * rng.next(), lintable: rng.next() < 0.7 }));
}

export const CONVENTION = [
  { how: "the agent copies the code nearby", written: false, lint: false, codemod: false },
  { how: "conventions written in AGENTS.md", written: true, lint: false, codemod: false },
  { how: "the same, plus lint rules the agent runs before it finishes", written: true, lint: true, codemod: false },
  { how: "the same, plus codemods that finished the migrations", written: true, lint: true, codemod: true },
] as const;
export type ConventionPolicy = (typeof CONVENTION)[number];
export const FOLLOWS_WRITTEN = 0.9;

// Each change touches 3 conventions; a slip copies the old pattern from nearby code.
export function convention(rng: Rng, cs: Convention[], n: number, p: ConventionPolicy) {
  let review = 0;
  let lintFixes = 0;
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < 3; j++) {
      const c = cs[rng.int(0, cs.length - 1)]!;
      const a = rng.next();
      const b = rng.next();
      const legacy = p.codemod && c.lintable ? 0 : c.legacy;
      const slip = (!p.written || a >= FOLLOWS_WRITTEN) && b < legacy;
      if (!slip) continue;
      if (p.lint && c.lintable) lintFixes++;
      else review++;
    }
  }
  const per1000 = (x: number) => (x / n) * 1_000;
  return { review: per1000(review), lintFixes: per1000(lintFixes) };
}
