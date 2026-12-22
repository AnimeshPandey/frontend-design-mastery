import { describe, expect, it } from "vitest";

const items = [
  { name: "framework major upgrade", kind: "debt", points: 8, value: 10 },
  { name: "server components", kind: "product", points: 6, value: 40 },
  { name: "checkout redesign", kind: "product", points: 9, value: 35 },
  { name: "flaky tests", kind: "debt", points: 5, value: 20 },
  { name: "error monitoring", kind: "debt", points: 3, value: 12 },
];

describe("Challenge 1 — selection with prerequisites", () => {
  it("finds the best set in which every chosen item's prerequisites are also chosen", async () => {
    // @ts-expect-error challenge
    const { selectWithPrerequisites } = await import("./tech-debt-and-roi.js");
    expect(selectWithPrerequisites(items, 20, {})).toEqual({ chosen: ["server components", "checkout redesign", "flaky tests"], value: 95 });
    expect(selectWithPrerequisites(items, 20, { "server components": ["framework major upgrade"] })).toEqual({ chosen: ["framework major upgrade", "server components", "flaky tests"], value: 70 });
    expect(selectWithPrerequisites(items, 13, { "server components": ["framework major upgrade"] })).toEqual({ chosen: ["checkout redesign", "error monitoring"], value: 47 });
    expect(selectWithPrerequisites(items, 20, { "server components": ["framework major upgrade"], "framework major upgrade": ["error monitoring"] })).toEqual({ chosen: ["checkout redesign", "flaky tests", "error monitoring"], value: 67 });
    const mutual = { "server components": ["framework major upgrade"], "framework major upgrade": ["server components"] };
    expect(selectWithPrerequisites(items, 20, mutual)).toEqual({ chosen: ["framework major upgrade", "server components", "flaky tests"], value: 70 });
    expect(selectWithPrerequisites(items, 0, {})).toEqual({ chosen: [], value: 0 });
  });
});

describe("Challenge 2 — discounted payback", () => {
  it("discounts each week's net saving and reports the payback week and the value at the horizon", async () => {
    // @ts-expect-error challenge
    const { discountedPayback } = await import("./tech-debt-and-roi.js");
    const base = { investment: 5_000, weeklySaving: 120, weeklyCost: 20, rampWeeks: 4, horizonWeeks: 104 };
    const flat = discountedPayback({ ...base, annualRate: 0 });
    expect(flat.week).toBe(52);
    expect(flat.npv).toBeCloseTo(5_220, 6);
    const r25 = discountedPayback({ ...base, annualRate: 0.25 });
    expect(r25.week).toBe(59);
    expect(r25.npv).toBeCloseTo(3_192.5132, 3);
    expect(discountedPayback({ ...base, annualRate: 1 }).week).toBe(89);
    const never = discountedPayback({ ...base, weeklySaving: 30, weeklyCost: 40, annualRate: 0.1 });
    expect(never.week).toBeNull();
    expect(never.npv).toBeCloseTo(-5_990.8819, 3);
  });
});
