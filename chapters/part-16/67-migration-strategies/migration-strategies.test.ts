import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { makeRoutes, simulate, sprintOf, type Route } from "./migration-strategies.js";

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
