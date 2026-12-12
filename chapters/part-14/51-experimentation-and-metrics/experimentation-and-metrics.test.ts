import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { aaTest, falsePositives, sampleRatioZ, srmFlagged, twoProportionZ, Z_95 } from "./experimentation-and-metrics.js";

describe("two-proportion z", () => {
  it("is zero for equal rates and signed by direction", () => {
    expect(twoProportionZ(100, 1000, 100, 1000)).toBe(0);
    expect(twoProportionZ(100, 1000, 130, 1000)).toBeGreaterThan(Z_95);
    expect(twoProportionZ(130, 1000, 100, 1000)).toBeLessThan(-Z_95);
  });

  it("returns one z per look", () => {
    expect(aaTest(mulberry32(1), 1000, 10, 0.1)).toHaveLength(10);
  });
});

describe("A/A false positives", () => {
  it("property: one look stays near α and peeking inflates it, across seeds", () => {
    for (const seed of [1, 2, 3]) {
      const r = falsePositives(mulberry32(seed), 2_000, 500, 10);
      expect(r.oneLookRate).toBeGreaterThan(0.03);
      expect(r.oneLookRate).toBeLessThan(0.07);
      expect(r.peekingRate).toBeGreaterThan(2 * r.oneLookRate);
    }
  });
});

describe("sample ratio mismatch", () => {
  it("flags 52/48 at 10,000 users but not 51/49", () => {
    expect(sampleRatioZ(5_200, 4_800)).toBeCloseTo(4, 6);
    expect(srmFlagged(5_200, 4_800)).toBe(true);
    expect(srmFlagged(5_100, 4_900)).toBe(false);
  });

  it("respects an intended uneven split", () => {
    expect(srmFlagged(9_000, 1_000, 0.9)).toBe(false);
    expect(srmFlagged(8_800, 1_200, 0.9)).toBe(true);
  });
});
