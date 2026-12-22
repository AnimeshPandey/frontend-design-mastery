import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { alertSpan, budgetSpent, burnRate, firstFire, MINUTES_28_DAYS, naiveAlerts, RULES, traffic, WINDOW_CHOICES } from "./slos-and-error-budgets.js";

const DAY = 1_440;

describe("burn rate", () => {
  it("is exactly 1 when the bad share equals the budget, and spending matches", () => {
    const t = traffic(mulberry32(1), 100, () => 0.01);
    const avg = burnRate(t, MINUTES_28_DAYS - 1, MINUTES_28_DAYS, 0.01);
    expect(Math.abs(avg - 1)).toBeLessThan(0.02);
    expect(Math.abs(budgetSpent(t, MINUTES_28_DAYS - 1, 0.01) - avg)).toBeLessThan(1e-9);
  });

  it("is 0 with no bad events", () => {
    const t = traffic(mulberry32(2), 10, () => 0);
    expect(burnRate(t, 500, 60, 0.01)).toBe(0);
  });
});

describe("alerts", () => {
  it("property: a healthy month never pages but a naive threshold does, across seeds", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const t = traffic(mulberry32(seed), 100, () => 0.003);
      for (const r of RULES) expect(firstFire(t, r, 0.01)).toBeNull();
      expect(naiveAlerts(t, 0.01)).toBeGreaterThan(20);
    }
  });

  it("property: a 20% regression pages within an hour, a 2% drift only tickets, within two days", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const spike = traffic(mulberry32(seed), 100, (m) => (m >= 10 * DAY ? 0.2 : 0.003));
      expect(firstFire(spike, RULES[0]!, 0.01, 10 * DAY)! - 10 * DAY).toBeLessThan(60);
      const drift = traffic(mulberry32(seed), 100, (m) => (m >= 10 * DAY ? 0.02 : 0.003));
      expect(firstFire(drift, RULES[0]!, 0.01)).toBeNull();
      expect(firstFire(drift, RULES[2]!, 0.01, 10 * DAY)! - 10 * DAY).toBeLessThan(2 * DAY);
    }
  });
});

describe("alertSpan", () => {
  it("fires at the same minute with or without the short window, and clears far sooner with it", () => {
    const start = 5_000;
    const t = traffic(mulberry32(1), 1, (m) => (m >= start && m < start + 60 ? 1 : 0));
    expect(WINDOW_CHOICES.map((c) => alertSpan(t, c, 0.01, start, start + 60))).toEqual([
      { toAlert: 8, afterFix: 51 },
      { toAlert: 8, afterFix: 4 },
      { toAlert: 21, afterFix: 338 },
      { toAlert: 21, afterFix: 28 },
      { toAlert: 43, afterFix: 4276 },
      { toAlert: 43, afterFix: 356 },
    ]);
  });

  it("is null when the rule never fires", () => {
    const t = traffic(mulberry32(2), 10, () => 0);
    expect(alertSpan(t, WINDOW_CHOICES[1], 0.01, 0, 0)).toBeNull();
  });
});
