import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CADENCE, FINDERS, ORDERS, burnDown, cadence, changes, find, findChance, loss, threats, type Threat } from "./threat-modeling-a-frontend.js";

const t = (id: string, likelihood: number, impact: number, cost: number, o: Partial<Threat> = {}): Threat => ({
  id, kind: "session", boundary: true, likelihood, impact, cost, listed: 0, ...o,
});

describe("threat modeling a frontend", () => {
  it("charges each threat for the share of the year it stays open", () => {
    const ts = [t("A", 0.5, 100, 60, { listed: 0 }), t("B", 0.5, 40, 6, { listed: 1 })];
    expect(burnDown(ts, ORDERS[0], 120)).toEqual({ yearLoss: 50 * 0.5 + 20 * (66 / 120), fixed: 2, left: 0 });
    expect(burnDown(ts, ORDERS[3], 120)).toEqual({ yearLoss: Math.round(20 * 0.05 + 50 * 0.55), fixed: 2, left: 0 });
    expect(burnDown([t("C", 1, 10, 200)], ORDERS[2], 120)).toEqual({ yearLoss: 10, fixed: 0, left: 10 });
  });

  it("finds logic flaws only through abuse cases", () => {
    const logic = t("L", 0.2, 50, 3, { kind: "logic" });
    expect(FINDERS.map((f) => findChance(logic, f))).toEqual([0.1, 0.3, 0.75]);
    const inj = t("I", 0.2, 50, 3, { kind: "injection", boundary: false });
    expect(FINDERS.map((f) => findChance(inj, f))).toEqual([0.8, 0.5, 0.5]);
    expect(find([logic, inj], [0.5, 0.5], FINDERS[2])).toEqual({ found: 1, missedLoss: 10 });
  });

  it("counts threat-days until a review or a session sees each new threat", () => {
    const base = { touchesBoundary: true, addsThreat: true, day: 100, flagged: true, sessionFinds: true, reviewerFinds: false };
    expect(CADENCE.map((c) => cadence([base], c))).toEqual([
      { threatDays: 264, openAtYearEnd: 0, hours: 40 },
      { threatDays: 265, openAtYearEnd: 1, hours: 0 },
      { threatDays: 0, openAtYearEnd: 0, hours: 43 },
    ]);
  });

  it("property: cost-adjusted order never loses to any other order on seeded threat lists, and finders nest", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const ts = threats(mulberry32(seed), 40);
      const r = ORDERS.map((o) => burnDown(ts, o, 80));
      for (const x of r) expect(r[3]!.yearLoss).toBeLessThanOrEqual(x.yearLoss + 1);
      const total = ts.reduce((s, x) => s + loss(x), 0);
      for (const x of r) expect(x.left).toBeLessThanOrEqual(Math.round(total) + 1);
      const rd = mulberry32(seed + 100);
      const d = ts.map(() => rd.next());
      const f = FINDERS.map((x) => find(ts, d, x));
      expect(f[2]!.found).toBeGreaterThanOrEqual(f[1]!.found);
      const cs = changes(mulberry32(seed), 120);
      const c = CADENCE.map((x) => cadence(cs, x));
      expect(c[2]!.threatDays).toBeLessThanOrEqual(c[0]!.threatDays);
    }
  });
});
