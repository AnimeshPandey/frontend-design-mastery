import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { SLICES, makeRoutes, seams, simulate, sprintOf, type Route } from "./migration-strategies.js";

const r = (id: number, traffic: number, defect = false): Route => ({ id, name: `/r${id}`, traffic, defect });
const four = [r(0, 0.1), r(1, 0.4, true), r(2, 0.2), r(3, 0.3, true)];

describe("migration plans", () => {
  it("gives Zipf traffic that sums to 1", () => {
    const routes = makeRoutes(mulberry32(1), 200, 0.08);
    expect(routes.reduce((s, x) => s + x.traffic, 0)).toBeCloseTo(1, 10);
    expect(Math.max(...routes.map((x) => x.traffic)) / Math.min(...routes.map((x) => x.traffic))).toBeCloseTo(200, 6);
  });

  it("assigns sprints in listed order, busiest first, or all at the end", () => {
    expect(sprintOf(four, 2, { order: "listed", bigBang: false, canary: 1 }, 2)).toEqual([1, 1, 2, 2]);
    expect(sprintOf(four, 2, { order: "busiest", bigBang: false, canary: 1 }, 2)).toEqual([2, 1, 2, 1]);
    expect(sprintOf(four, 2, { order: "listed", bigBang: true, canary: 1 }, 2)).toEqual([2, 2, 2, 2]);
  });

  it("measures value, exposure and rollback size", () => {
    const busiest = simulate(four, 2, { order: "busiest", bigBang: false, canary: 1 }, 2);
    expect(busiest.migratedBy[0]).toBeCloseTo(0.7);
    expect(busiest.worstExposure).toBeCloseTo(0.7);
    const listed = simulate(four, 2, { order: "listed", bigBang: false, canary: 0.1 }, 2);
    expect(listed.worstExposure).toBeCloseTo(0.04);
    const bang = simulate(four, 2, { order: "listed", bigBang: true, canary: 1 }, 2);
    expect([bang.firstLive, bang.meanMigrated, bang.rollbackRoutes]).toEqual([2, 0.5, 4]);
  });

  it("property: the strangler never exposes more at once than big bang, and busiest-first always moves traffic sooner", () => {
    for (let seed = 0; seed < 200; seed++) {
      const routes = makeRoutes(mulberry32(seed), 120, 0.1);
      const bang = simulate(routes, 10, { order: "listed", bigBang: true, canary: 1 }, 12);
      const listed = simulate(routes, 10, { order: "listed", bigBang: false, canary: 1 }, 12);
      const busiest = simulate(routes, 10, { order: "busiest", bigBang: false, canary: 1 }, 12);
      const sooner = busiest.migratedBy.every((x, i) => x >= listed.migratedBy[i]! - 1e-12);
      if (listed.worstExposure > bang.worstExposure + 1e-12 || !sooner) throw new Error(`seed ${seed}`);
    }
  });
});

describe("seams", () => {
  it("counts navigations between the apps: whole sections keep them inside one app", () => {
    const routes = [r(0, 0.05), r(1, 0.45), r(2, 0.15), r(3, 0.35)];
    const area = [0, 1, 1, 2];
    expect(SLICES.map((s) => seams(routes, area, 2, s, 2))).toEqual([
      { meanMoved: 0.5, meanPageLoads: 0, worstPageLoads: 0, waitPer1000: 0 },
      { meanMoved: 0.75, meanPageLoads: 0.14, worstPageLoads: 0.28, waitPer1000: 84 },
      { meanMoved: 0.9, meanPageLoads: 0.122, worstPageLoads: 0.244, waitPer1000: 73 },
      { meanMoved: 0.8, meanPageLoads: 0.048, worstPageLoads: 0.096, waitPer1000: 29 },
      { meanMoved: 0.7, meanPageLoads: 0.048, worstPageLoads: 0.096, waitPer1000: 29 },
    ]);
  });
});
