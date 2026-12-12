import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { GOALS, MAX_BEHIND, MEMORY, SHELLS, UPDATES, exposure, memory, payloads, restartRates, updates } from "./desktop-shells-and-long-lived-clients.js";

describe("desktop shells and long-lived clients", () => {
  it("exposes only the channels the UI needs, and validation closes the rest", () => {
    expect(exposure(SHELLS[1]).callable).toHaveLength(12);
    const narrow = exposure(SHELLS[2]);
    expect(narrow.callable).toHaveLength(8);
    expect(narrow.dangerous).toEqual(["open-external", "save-download", "fetch-proxy"]);
    expect(narrow.goals).toEqual(["run a program", "write a file", "reach the internal network"]);
    expect(exposure(SHELLS[3]).goals).toEqual([]);
  });

  it("draws payload goals from the known goals", () => {
    const ps = payloads(mulberry32(1), 100);
    expect(ps).toHaveLength(100);
    expect(ps.every((g) => g in GOALS)).toBe(true);
    expect(payloads(mulberry32(1), 100)).toEqual(ps);
  });

  it("keeps daily restarters current and lets an install that never restarts fall behind", () => {
    expect(updates(mulberry32(2), [1], UPDATES[0])).toEqual({ latestShare: 1, maxBehind: 0, supportFor995: 1, forcedPer1000: 0 });
    expect(updates(mulberry32(2), [0], UPDATES[0]).maxBehind).toBe(12);
    expect(updates(mulberry32(2), [0, 0, 0], UPDATES[2]).maxBehind).toBeLessThanOrEqual(MAX_BEHIND);
  });

  it("reloads while idle instead of crashing, and discarding hidden workspaces reloads less", () => {
    const rates = restartRates(mulberry32(3), 2_000);
    const [never, idle, discard] = MEMORY.map((m) => memory(mulberry32(4), rates, m, 30));
    expect(never!.crashesPer1000).toBeGreaterThan(100);
    expect(idle!.crashesPer1000).toBe(0);
    expect(discard!.idleReloads).toBeLessThan(idle!.idleReloads);
    expect(discard!.peakP95).toBeLessThan(idle!.peakP95);
  });

  it("property: each update policy needs no wider support window than the one before, and blocking caps how far behind installs fall", () => {
    for (let seed = 0; seed < 5; seed++) {
      const rates = restartRates(mulberry32(seed), 2_000);
      const r = UPDATES.map((u) => updates(mulberry32(seed + 50), rates, u));
      expect(r[1]!.supportFor995).toBeLessThanOrEqual(r[0]!.supportFor995);
      expect(r[2]!.supportFor995).toBeLessThanOrEqual(r[1]!.supportFor995);
      expect(r[2]!.maxBehind).toBeLessThanOrEqual(MAX_BEHIND);
      expect(r[2]!.supportFor995).toBeLessThanOrEqual(MAX_BEHIND + 1);
    }
  });
});
