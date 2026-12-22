import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { LATENCY, RESTORES, backNavigations, bfcacheEligible, browse, makeSite, pick, restoreRun, type Policy } from "./prefetch-prerender-and-bfcache.js";

describe("navigation model", () => {
  it("builds pages with distinct links that never point to themselves", () => {
    const site = makeSite(mulberry32(1), 20, 6);
    site.links.forEach((ls, r) => {
      expect(new Set(ls).size).toBe(6);
      expect(ls).not.toContain(r);
    });
    expect(pick(mulberry32(2), [3], site.weight)).toBe(3);
  });

  it("property: every policy stays between prerender-fast and no-prefetch-slow, and no prefetch wastes nothing", () => {
    const policies: Policy[] = ["no prefetch", "prefetch every link in the viewport", "prefetch on hover (65 ms)", "prefetch the 2 most likely next pages", "prerender the most likely next page"];
    for (let seed = 0; seed < 20; seed++) {
      const site = makeSite(mulberry32(seed), 30, 6);
      const none = browse(mulberry32(seed + 1), site, "no prefetch", 500);
      expect([none.hitRate, none.wastedKB, none.meanMs]).toEqual([0, 0, LATENCY.miss]);
      for (const p of policies) {
        const r = browse(mulberry32(seed + 1), site, p, 500);
        expect(r.meanMs).toBeLessThanOrEqual(LATENCY.miss);
        expect(r.meanMs).toBeGreaterThanOrEqual(LATENCY.prerendered);
      }
      const all = browse(mulberry32(seed + 1), site, "prefetch every link in the viewport", 500);
      const top2 = browse(mulberry32(seed + 1), site, "prefetch the 2 most likely next pages", 500);
      expect(all.hitRate).toBeGreaterThanOrEqual(top2.hitRate);
      expect(all.wastedKB).toBeGreaterThan(top2.wastedKB);
    }
  });
});

describe("back/forward cache", () => {
  it("restores only pages with no blockers", () => {
    expect(bfcacheEligible({ unloadListener: false, noStore: false, openWebSocket: false })).toBe(true);
    for (const k of ["unloadListener", "noStore", "openWebSocket"] as const) {
      const page = { unloadListener: false, noStore: false, openWebSocket: false, [k]: true };
      expect(backNavigations(mulberry32(3), page, 100).restoredRate).toBe(0);
    }
  });
});

describe("restoreRun", () => {
  it("trades how fast a restored page settles against data left outdated", () => {
    const trips = [
      { awayMs: 10_000, changed: false },
      { awayMs: 30_000, changed: true },
      { awayMs: 120_000, changed: true },
      { awayMs: 300_000, changed: false },
    ];
    expect(RESTORES.map((r) => restoreRun(trips, r))).toEqual([
      { settledMs: 450, outdatedPct: 0, kb: 120 },
      { settledMs: 10, outdatedPct: 50, kb: 0 },
      { settledMs: 460, outdatedPct: 0, kb: 120 },
      { settledMs: 47.5, outdatedPct: 25, kb: 4 },
      { settledMs: 85, outdatedPct: 0, kb: 8 },
    ]);
  });
});
