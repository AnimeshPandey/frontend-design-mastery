import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { measure, median } from "./performance-regression-and-budgets.js";

describe("Challenge 1 — CUSUM change detection", () => {
  it("finds a 3% shift in nightly medians and stays quiet without one", async () => {
    // @ts-expect-error challenge
    const { cusum } = await import("./performance-regression-and-budgets.js");
    expect(cusum([10, 10, 10, 13, 13, 13, 13], { target: 10, slack: 1, threshold: 5 })).toBe(5);
    expect(cusum([10, 11, 9, 10, 11, 9], { target: 10, slack: 1, threshold: 5 })).toBeNull();
    const nightly = (seed: number, shiftAt: number) => {
      const rng = mulberry32(seed);
      return Array.from({ length: 60 }, (_, i) =>
        median(Array.from({ length: 5 }, () => measure(rng, i < shiftAt ? 1_000 : 1_030))),
      );
    };
    const opts = { target: 1_000, slack: 15, threshold: 300 };
    const at = cusum(nightly(5, 30), opts);
    expect(at).toBeGreaterThanOrEqual(30);
    expect(cusum(nightly(6, 60), opts)).toBeNull();
  });
});

describe("Challenge 2 — per-route budgets", () => {
  it("totals each route's chunks, flags routes over budget and names the chunk that grew most", async () => {
    // @ts-expect-error challenge
    const { checkBudgets } = await import("./performance-regression-and-budgets.js");
    const routes = { "/": ["runtime", "vendor", "home"], "/checkout": ["runtime", "vendor", "checkout", "forms"] };
    const before = { runtime: 10, vendor: 120, home: 30, checkout: 40, forms: 20 };
    const after = { runtime: 10, vendor: 125, home: 31, checkout: 70, forms: 22 };
    const budgets = { "/": 170, "/checkout": 200 };
    expect(checkBudgets(routes, before, after, budgets)).toEqual([
      { route: "/", kb: 166, budget: 170, over: false, grewMost: "vendor" },
      { route: "/checkout", kb: 227, budget: 200, over: true, grewMost: "checkout" },
    ]);
  });
});
