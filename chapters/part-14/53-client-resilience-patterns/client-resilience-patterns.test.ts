import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { OVERLOAD_POLICIES, POLICIES, overload, renderPages, simulate, type Overload, type Scenario } from "./client-resilience-patterns.js";

const scenario: Scenario = { durationMs: 60_000, perSecond: 50, incident: [20_000, 40_000], incidentFailRate: 0.9, baseFailRate: 0.01 };
const [none, naive, budget, both] = POLICIES.map((p) => p);

describe("retry policies", () => {
  it("no retries sends exactly one call per request", () => {
    expect(simulate(mulberry32(1), none!, scenario).amplification).toBe(1);
  });

  it("property: naive retries amplify about 3.4×, a budget caps near 1.1×, the breaker sheds load", () => {
    for (let seed = 1; seed <= 10; seed++) {
      expect(simulate(mulberry32(seed), naive!, scenario).amplification).toBeGreaterThan(3.2);
      expect(simulate(mulberry32(seed), budget!, scenario).amplification).toBeLessThan(1.15);
      expect(simulate(mulberry32(seed), both!, scenario).amplification).toBeLessThan(0.5);
    }
  });

  it("with a healthy dependency every policy succeeds about 99%", () => {
    const calm = { ...scenario, incidentFailRate: 0.01 };
    for (const p of POLICIES) expect(simulate(mulberry32(3), p, calm).overallSuccess).toBeGreaterThan(0.98);
  });
});

describe("error boundaries", () => {
  it("property: page-level loss is 1 - (1 - p)^n of slots, region loss is p", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const r = renderPages(mulberry32(seed), 5_000, 12, 0.02);
      expect(Math.abs(r.pageLevelLost - (1 - 0.98 ** 12))).toBeLessThan(0.02);
      expect(Math.abs(r.regionLost - 0.02)).toBeLessThan(0.005);
    }
  });
});

describe("overload", () => {
  it("retries keep the queue full of dead calls after capacity returns; the breaker drains it", () => {
    const tiny: Overload = { durationMs: 7_000, perSecond: 10, capacity: 30, slowCapacity: 0, slowdown: [0, 1_000], timeoutMs: 100 };
    const fixed = { next: () => 0.2, int: () => 0 };
    expect(OVERLOAD_POLICIES.map((p) => overload(fixed, p, tiny))).toEqual([
      { callsPerSecondAfter: 10, success: 56 / 70, wasted: 14 / 70, downAfterS: 1 },
      { callsPerSecondAfter: 40, success: 0, wasted: 1, downAfterS: null },
      { callsPerSecondAfter: 233 / 6, success: 0, wasted: 1, downAfterS: null },
      { callsPerSecondAfter: 61 / 6, success: 50 / 70, wasted: 31 / 81, downAfterS: 1 },
      { callsPerSecondAfter: 11 / 6, success: 11 / 70, wasted: 20 / 31, downAfterS: 5 },
    ]);
  });
});
