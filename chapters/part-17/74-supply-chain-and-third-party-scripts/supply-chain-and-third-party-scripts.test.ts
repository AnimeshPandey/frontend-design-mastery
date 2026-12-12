import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { THIRD_PARTIES, closure, exposedApps, makeApps, makeEcosystem, mainThread, sri, tamperedRuns } from "./supply-chain-and-third-party-scripts.js";

describe("dependency reach", () => {
  it("follows transitive edges once each", () => {
    expect([...closure([[1, 2], [2], [0]], [0])].sort()).toEqual([0, 1, 2]);
    expect([...closure([[], [0], []], [2])]).toEqual([2]);
  });

  it("property: stricter install policies never expose more apps", () => {
    for (let seed = 0; seed < 20; seed++) {
      const deps = makeEcosystem(mulberry32(seed), 400);
      const apps = makeApps(mulberry32(seed + 1), deps, 40, 10);
      const bad = mulberry32(seed + 2).int(0, 399);
      const holders = apps.filter((a) => a.has(bad)).length;
      const ranges = exposedApps(mulberry32(seed + 3), apps, bad, "version ranges, no lockfile", 6);
      const bot = exposedApps(mulberry32(seed + 3), apps, bad, "lockfile, update bot merges daily", 6);
      expect(ranges).toBeLessThanOrEqual(holders);
      expect(bot).toBeLessThanOrEqual(holders);
      expect(exposedApps(mulberry32(seed + 3), apps, bad, "lockfile, 3-day minimum release age", 6)).toBe(0);
      expect(exposedApps(mulberry32(seed + 3), apps, bad, "version ranges, no lockfile", 24)).toBe(holders);
    }
  });
});

describe("third-party scripts", () => {
  it("computes SRI hashes in the browser's format", () => {
    expect(sri("alert('Hello, world.');", "sha256")).toBe("sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng=");
  });

  it("SRI blocks every tampered pinned script and nothing else", () => {
    for (const t of THIRD_PARTIES) {
      expect(tamperedRuns(t.name, false)).toBe(1);
      expect(tamperedRuns(t.name, true)).toBe(t.evergreen ? 1 : 0);
    }
    expect(tamperedRuns("none", true)).toBe(0);
  });

  it("lazy loading never costs more main-thread time", () => {
    for (let seed = 0; seed < 10; seed++) {
      const eager = mainThread(mulberry32(seed), 200, false);
      const lazy = mainThread(mulberry32(seed), 200, true);
      expect(lazy.busy).toBeLessThan(eager.busy);
      expect(lazy.blocking).toBeLessThan(eager.blocking);
    }
  });
});
