import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  RACE_GATES,
  detectFlaky,
  evaluateGate,
  greedy,
  intermittentBug,
  makeSuite,
  roundRobin,
  runIsRed,
  testDurations,
} from "./testing-architecture.js";

describe("flaky suites", () => {
  it("builds 50 flaky tests out of 500", () => {
    expect(makeSuite(mulberry32(1)).flakeRates.filter((r) => r > 0)).toHaveLength(50);
  });

  it("a deterministic bug fails every retry and is always caught unless quarantined", () => {
    const suite = makeSuite(mulberry32(2));
    const gate = { retries: 3, quarantined: new Set<number>() };
    expect(runIsRed(mulberry32(3), suite, gate, 10)).toBe(true);
    expect(runIsRed(mulberry32(3), suite, { ...gate, quarantined: new Set([10]) }, 10)).toBe(false);
  });

  it("property: about 1 - 0.98^50 of clean runs are red without retries, and retries cut it below 5%", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const suite = makeSuite(mulberry32(seed));
      const none = evaluateGate(mulberry32(seed + 10), suite, { retries: 0, quarantined: new Set() }, 2_000).falseRedRate;
      expect(Math.abs(none - (1 - 0.98 ** 50))).toBeLessThan(0.04);
      expect(evaluateGate(mulberry32(seed + 20), suite, { retries: 1, quarantined: new Set() }, 2_000).falseRedRate).toBeLessThan(0.05);
    }
  });

  it("detection only quarantines tests that are actually flaky", () => {
    const suite = makeSuite(mulberry32(4));
    for (const i of detectFlaky(mulberry32(5), suite, 100)) expect(suite.flakeRates[i]).toBeGreaterThan(0);
  });
});

describe("sharding", () => {
  it("property: both strategies place every millisecond, and least-loaded is never worse than round-robin here", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const d = testDurations(mulberry32(seed));
      const total = d.reduce((a, b) => a + b, 0);
      const rr = roundRobin(d, 8);
      const g = greedy(d, 8);
      expect(rr.reduce((a, b) => a + b, 0)).toBe(total);
      expect(g.reduce((a, b) => a + b, 0)).toBe(total);
      expect(Math.max(...g)).toBeLessThanOrEqual(Math.max(...rr));
    }
  });
});

describe("intermittentBug", () => {
  it("retries hide a race that fails half its attempts unless a pass on retry is reported", () => {
    expect(RACE_GATES.map((g) => intermittentBug(g, 0.5))).toEqual([
      { blocked: 0.5, reported: 0, runsUntilHeard: 2 },
      { blocked: 0.25, reported: 0, runsUntilHeard: 4 },
      { blocked: 0.125, reported: 0, runsUntilHeard: 8 },
      { blocked: 0.25, reported: 0.25, runsUntilHeard: 2 },
      { blocked: 0.125, reported: 0.375, runsUntilHeard: 2 },
    ]);
  });
});
