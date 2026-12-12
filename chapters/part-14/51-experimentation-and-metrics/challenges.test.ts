import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { aaTest } from "./experimentation-and-metrics.js";

describe("Challenge 1 — sample-ratio chi-square", () => {
  it("handles any number of arms and flags at p < 0.001", async () => {
    // @ts-expect-error challenge
    const { srmChiSquare } = await import("./experimentation-and-metrics.js");
    const two = srmChiSquare([5_200, 4_800], [0.5, 0.5]);
    expect(two.chi2).toBeCloseTo(16, 6);
    expect([two.df, two.flagged]).toEqual([1, true]);
    const third = 1 / 3;
    expect(srmChiSquare([3_400, 3_300, 3_300], [third, third, third])).toMatchObject({ df: 2, flagged: false });
    expect(srmChiSquare([3_600, 3_200, 3_200], [third, third, third]).chi2).toBeCloseTo(32, 6);
    expect(srmChiSquare([3_600, 3_200, 3_200], [third, third, third]).flagged).toBe(true);
  });
});

describe("Challenge 2 — O'Brien-Fleming boundaries", () => {
  it("computes boundaries and keeps peeking near α", async () => {
    // @ts-expect-error challenge
    const { obrienFleming, firstCrossing } = await import("./experimentation-and-metrics.js");
    expect(obrienFleming(5, 2.04).map((b: number) => Number(b.toFixed(2)))).toEqual([4.56, 3.23, 2.63, 2.28, 2.04]);
    expect(firstCrossing([1, 3.5, 2.7], [4, 3, 2.5])).toBe(1);
    expect(firstCrossing([1, 2, 2.4], [4, 3, 2.5])).toBeNull();
    const bounds = obrienFleming(10, 2.087);
    const rng = mulberry32(9);
    let stopped = 0;
    for (let r = 0; r < 2_000; r++) if (firstCrossing(aaTest(rng, 500, 10, 0.1), bounds) !== null) stopped++;
    expect(stopped / 2_000).toBeLessThan(0.065);
  });
});
