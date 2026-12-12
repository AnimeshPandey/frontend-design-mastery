import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { GATE, JUDGE, ROLLOUT, changes, evaluate, judge, outputs, releases, rollout } from "./releasing-prompt-and-model-changes.js";

describe("releasing prompt and model changes", () => {
  it("gives a perfect judge a kappa of 1 and a judge that always passes a kappa of 0", () => {
    const hs = [true, true, false, true, false];
    expect(judge(mulberry32(1), hs, { how: "perfect", catches: 1, passes: 1 })).toEqual({ agreement: 1, kappa: 1, missedPer100: 0 });
    const always = judge(mulberry32(1), hs, { how: "always", catches: 0, passes: 1 });
    expect(always.agreement).toBeCloseTo(0.6);
    expect(always.kappa).toBeCloseTo(0);
    expect(always.missedPer100).toBe(100);
  });

  it("skips evaluation only for unevaluated changes and moving models, and rolls back fastest per slice", () => {
    const rs = [
      { model: false, regression: true, slice: 0.1 },
      { model: true, regression: false, slice: 0.1 },
    ];
    const miss = { next: () => 0.99 } as unknown as ReturnType<typeof mulberry32>;
    expect(ROLLOUT.map((r) => rollout(miss, rs, r).skipped)).toEqual([2, 0, 0, 0]);
    expect(ROLLOUT.map((r) => rollout(miss, rs, r).medianHours)).toEqual([70, 70, 70, 6]);
    expect(rollout(miss, rs, ROLLOUT[3]).hit).toBe(10_000 * 0.1 * 0.05 * 6);
  });

  it("property: more examples ship fewer harmful changes, the interval gate ships the fewest, and better judges agree more", () => {
    for (let seed = 0; seed < 3; seed++) {
      const cs = changes(mulberry32(seed), 300);
      const [ten, fifty, four, interval] = GATE.map((g) => evaluate(mulberry32(seed + 1), cs, g));
      expect(four!.worseShipped).toBeLessThanOrEqual(fifty!.worseShipped);
      expect(fifty!.worseShipped).toBeLessThanOrEqual(ten!.worseShipped);
      expect(interval!.worseShipped).toBeLessThanOrEqual(four!.worseShipped);
      const hs = outputs(mulberry32(seed + 2), 2_000);
      const ks = JUDGE.map((j) => judge(mulberry32(seed + 3), hs, j).kappa);
      expect(ks[3]!).toBeGreaterThan(ks[0]!);
      const rs = releases(mulberry32(seed + 4));
      const [prod, , , sliced] = ROLLOUT.map((r) => rollout(mulberry32(seed + 5), rs, r));
      expect(sliced!.hit).toBeLessThanOrEqual(prod!.hit);
    }
  });
});
