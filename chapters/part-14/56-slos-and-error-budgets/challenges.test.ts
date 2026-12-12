import { describe, expect, it } from "vitest";

describe("Challenge 1 — streaming multi-window burn-rate alert", () => {
  it("fires when both windows burn too fast and stops when the short window recovers", async () => {
    // @ts-expect-error challenge
    const { createBurnRateAlert } = await import("./slos-and-error-budgets.js");
    const alert = createBurnRateAlert({ budget: 0.01, rules: [{ name: "page", long: 60, short: 5, burn: 14.4 }] });
    const firing: number[] = [];
    for (let m = 0; m < 200; m++) {
      const bad = m >= 60 && m < 150 ? 20 : 0;
      if (alert.minute(bad, 100).includes("page")) firing.push(m);
    }
    expect(firing[0]).toBe(103);
    expect(firing.at(-1)).toBe(150);
    expect(firing).toHaveLength(48);
  });
});

describe("Challenge 2 — SLI from RUM events", () => {
  it("keeps the worst INP per page view, drops duplicates and views with no interaction", async () => {
    // @ts-expect-error challenge
    const { sliFromEvents } = await import("./slos-and-error-budgets.js");
    const events = [
      { id: "e1", view: "a", metric: "INP", value: 80 },
      { id: "e2", view: "a", metric: "INP", value: 240 },
      { id: "e2", view: "a", metric: "INP", value: 240 },
      { id: "e3", view: "b", metric: "INP", value: 150 },
      { id: "e4", view: "c", metric: "LCP", value: 3_000 },
      { id: "e5", view: "d", metric: "INP", value: 200 },
      { id: "e6", view: "e", metric: "INP", value: 900 },
    ];
    expect(sliFromEvents(events, { metric: "INP", goodAtMost: 200 })).toEqual({ good: 2, total: 4, ratio: 0.5 });
  });
});
