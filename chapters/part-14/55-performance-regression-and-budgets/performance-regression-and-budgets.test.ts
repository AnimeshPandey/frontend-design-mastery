import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  BASELINES,
  DETECTORS,
  evaluate,
  evaluateBaseline,
  gaussian,
  mad,
  measure,
  median,
  robust,
  runsPerCheck,
  trueTimes,
} from "./performance-regression-and-budgets.js";

describe("robust statistics", () => {
  it("median and MAD ignore a single outlier", () => {
    expect(median([1, 2, 3, 4, 100])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(mad([1, 2, 3, 4, 100])).toBe(1);
  });

  it("gaussian draws have mean near 0 and spread near 1", () => {
    const rng = mulberry32(1);
    const xs = Array.from({ length: 20_000 }, () => gaussian(rng));
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(Math.abs(sd - 1)).toBeLessThan(0.03);
  });

  it("measurements centre on the true time", () => {
    const rng = mulberry32(2);
    expect(Math.abs(median(Array.from({ length: 5_000 }, () => measure(rng, 1_000))) - 1_000)).toBeLessThan(10);
  });
});

describe("detectors", () => {
  it("property: the robust detector keeps false alarms under 8% and gains power with more runs", () => {
    for (let seed = 1; seed <= 4; seed++) {
      expect(evaluate(mulberry32(seed), robust(5), 500, 0)).toBeLessThan(0.08);
      expect(evaluate(mulberry32(seed), robust(15), 500, 0.05)).toBeGreaterThan(evaluate(mulberry32(seed), robust(5), 500, 0.05));
    }
  });

  it("property: a single-run threshold alarms on more than 15% of unchanged builds", () => {
    for (let seed = 1; seed <= 4; seed++) expect(evaluate(mulberry32(seed), DETECTORS[0]!, 500, 0)).toBeGreaterThan(0.15);
  });
});

describe("where the baseline runs", () => {
  it("places baseline and candidate runs so drift and machine speed show in the medians", () => {
    const jobs = Array.from({ length: 31 }, (_, i) => ({ speed: i === 30 ? 1.1 : 1, drift: 0.01 }));
    const shape = (xs: number[]) => [xs.length, Math.round(median(xs))];
    expect(
      BASELINES.map((b) => {
        const t = trueTimes(b, jobs, 0.1);
        return { runs: runsPerCheck(b), history: shape(t.history), candidate: shape(t.candidate) };
      }),
    ).toEqual([
      { runs: 15, history: [30, 1000], candidate: [15, 1295] },
      { runs: 45, history: [30, 1000], candidate: [45, 1476] },
      { runs: 45, history: [30, 1145], candidate: [15, 1507] },
      { runs: 45, history: [30, 1220], candidate: [15, 1342] },
      { runs: 15, history: [10, 1070], candidate: [5, 1177] },
    ]);
  });

  it("property: a stored baseline alarms more with more runs, and interleaving on one machine alarms least", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const [stored15, stored45, , interleaved] = BASELINES.map((b) => evaluateBaseline(mulberry32(seed), b, 500, 0));
      expect(stored45!).toBeGreaterThan(stored15!);
      expect(stored15!).toBeGreaterThan(interleaved!);
    }
  });
});
