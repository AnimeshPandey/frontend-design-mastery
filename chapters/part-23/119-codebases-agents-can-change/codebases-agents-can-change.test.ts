import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, CONVENTION, FLAKY, checks, convention, conventions, flaky, tasks, testRuns, type Task, type TaskRun, type Test } from "./codebases-agents-can-change.js";

const task = (over: Partial<Task>): Task => ({ typeError: false, logicBug: false, covered: false, style: false, boundary: false, ...over });
const test = (over: Partial<Test>): Test => ({ flaky: false, known: false, r1: 0.5, r2: 0.5, r3: 0.5, ...over });
const run = (tests: Partial<Test>[], over: Partial<TaskRun> = {}): TaskRun => ({ tests: tests.map(test), bug: false, race: false, ...over });

describe("codebases agents can change", () => {
  it("catches only what the agent can run in time", () => {
    const ts = [task({ typeError: true }), task({ logicBug: true, covered: true }), task({ logicBug: true }), task({ boundary: true })];
    const r = CHECKS.map((c) => checks(ts, c));
    expect(r.map(({ typeErrors, logic, other }) => [typeErrors, logic, other])).toEqual([
      [250, 500, 250],
      [250, 500, 250],
      [0, 250, 250],
      [0, 250, 0],
    ]);
    expect(r[1]!.minutes).toBe(10);
    expect(r[2]!.minutes).toBeCloseTo(1);
    expect(r[3]!.minutes).toBeCloseTo(7 / 6);
  });

  it("chases a flaky failure, or hides a real one, depending on the policy", () => {
    const rs = [
      run([{ flaky: true, known: true, r1: 0.01, r2: 0.5 }, {}]),
      run([{ flaky: true, known: true, r1: 0.5, r2: 0.5 }, {}], { bug: true }),
      run([{}, { r1: 0.2, r2: 0.9 }], { race: true }),
    ];
    expect(FLAKY.map((f) => flaky(rs, f))).toEqual([
      { chased: 1_000 / 3, hidden: 0, runs: 2 },
      { chased: 0, hidden: 1_000 / 3, runs: 3 },
      { chased: 0, hidden: 1_000 / 3, runs: 2 },
      { chased: 0, hidden: 1_000 / 3, runs: 3 + 2 / 3 },
    ]);
  });

  it("sends nothing to review once every convention is a lint rule with no old examples", () => {
    const cs = [{ legacy: 0.6, lintable: true }];
    const r = CONVENTION.map((p) => convention(mulberry32(3), cs, 2_000, p));
    expect(r[3]).toEqual({ review: 0, lintFixes: 0 });
    expect(r[2]!.review).toBe(0);
    expect(r[2]!.lintFixes).toBeGreaterThan(0);
    expect(r[0]!.review).toBeGreaterThan(r[1]!.review);
  });

  it("property: faster checks, smarter re-runs and enforced conventions never send more to review", () => {
    for (let seed = 0; seed < 5; seed++) {
      const c = CHECKS.map((x) => checks(tasks(mulberry32(seed), 2_000), x));
      expect(c[3]!.typeErrors + c[3]!.logic + c[3]!.other).toBeLessThanOrEqual(c[2]!.typeErrors + c[2]!.logic + c[2]!.other);
      expect(c[2]!.logic).toBeLessThanOrEqual(c[0]!.logic);
      const rs = testRuns(mulberry32(seed + 1), 500);
      const f = FLAKY.map((x) => flaky(rs, x));
      expect(f[1]!.chased).toBeLessThanOrEqual(f[0]!.chased);
      expect(f[3]!.chased).toBeLessThanOrEqual(f[1]!.chased);
      expect(f[3]!.hidden).toBeLessThanOrEqual(f[2]!.hidden);
      const cs = conventions(mulberry32(seed + 2));
      const v = CONVENTION.map((p) => convention(mulberry32(seed + 3), cs, 2_000, p));
      expect(v[1]!.review).toBeLessThanOrEqual(v[0]!.review);
      expect(v[2]!.review).toBeLessThanOrEqual(v[1]!.review);
      expect(v[3]!.lintFixes).toBe(0);
    }
  });
});
