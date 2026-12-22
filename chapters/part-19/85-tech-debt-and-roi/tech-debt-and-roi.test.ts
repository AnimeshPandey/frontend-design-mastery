import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { greedy, optimum, payback, randomItems, weeklySaving, type BuildCase } from "./tech-debt-and-roi.js";

const build: BuildCase = { engineers: 60, runsPerDay: 5, minutesBefore: 24, minutesAfter: 9, waitShare: 0.4, hourlyCost: 100, investment: 40_000, weeklyRunCost: 1_200, rampWeeks: 4 };

describe("selection", () => {
  it("property: the best combination fits the capacity and never loses to ranking by value per point", () => {
    for (let seed = 0; seed < 200; seed++) {
      const items = randomItems(mulberry32(seed), 10);
      const cap = mulberry32(seed + 1).int(5, 40);
      const g = greedy(items, cap);
      const o = optimum(items, cap);
      expect(o.chosen.reduce((a, i) => a + i.points, 0)).toBeLessThanOrEqual(cap);
      expect(g.chosen.reduce((a, i) => a + i.points, 0)).toBeLessThanOrEqual(cap);
      expect(o.value).toBeGreaterThanOrEqual(g.value);
    }
  });
});

describe("payback", () => {
  it("prices the saving and finds the first week in the black", () => {
    expect(weeklySaving(build)).toBeCloseTo(15_000, 9);
    const p = payback(build);
    expect(p.week).toBe(5);
    expect(p.timeline[3]).toBeLessThan(0);
    expect(p.timeline[4]).toBeGreaterThanOrEqual(0);
    expect(payback({ ...build, minutesAfter: 23 }).week).toBeNull();
  });
});

describe("optimum", () => {
  it("refuses more than 30 items instead of overflowing its 32-bit subset mask", () => {
    const items = Array.from({ length: 31 }, (_, k) => ({ name: `i${k}`, kind: "debt" as const, points: 1, value: 1 }));
    expect(() => optimum(items, 5)).toThrow(RangeError);
  });
});
