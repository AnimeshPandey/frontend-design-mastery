import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECT, PROTECT, ROLLOUT, detect, incidents, merchants, pages, protect, rollout, type Attack, type Incident, type Merchant } from "./payment-pages-and-script-integrity.js";

const attack = (over: Partial<Attack>): Attack => ({ days: 10, firstParty: false, newHost: false, overlay: false, found: 2, ...over });
const incident = (over: Partial<Incident>): Incident => ({ cloaked: false, reports: false, scanPhase: 0.5, reportDelay: 0.01, days: 30, ...over });

describe("payment pages and script integrity", () => {
  it("stops each kind of skimmer with the control that can see it", () => {
    const page = { attacks: [attack({}), attack({ newHost: true }), attack({ firstParty: true }), attack({ firstParty: true, overlay: true })], updates: 10, repin: 2 };
    expect(PROTECT.map((p) => protect([page], p).skimDays / 1_000)).toEqual([40, 30, 4, 2]);
    expect(PROTECT.map((p) => protect([page], p).broken)).toEqual([0, 0, 20, 0]);
    expect(protect([page], PROTECT[0]).cards).toBe(40 * 100 * 1_000);
  });

  it("notices what a scanner can see, and what real browsers report", () => {
    const is = [incident({}), incident({ cloaked: true, reports: true }), incident({ cloaked: true }), incident({ days: 2, scanPhase: 0.9 })];
    expect(DETECT.map((p) => detect(is, p))).toEqual([
      { missed: 3, withinDay: 0, skimDays: (3.5 + 30 + 30 + 2) / 4 },
      { missed: 2, withinDay: 2, skimDays: (0.5 + 30 + 30 + 0.9) / 4 },
      { missed: 3, withinDay: 1, skimDays: (30 + 0.01 + 30 + 2) / 4 },
      { missed: 1, withinDay: 3, skimDays: (0.5 + 0.01 + 30 + 0.9) / 4 },
    ]);
  });

  it("breaks checkouts for needed scripts nobody saw, and allowlists a skimmer nobody reviewed", () => {
    const m: Merchant = { unknown: [{ rate: 50, needed: true, roll: 0.5 }, { rate: 0.001, needed: true, roll: 0.5 }, { rate: 500, needed: false, roll: 0.5 }], skimmer: true };
    const r = ROLLOUT.map((p) => rollout([m], p));
    expect(r.map((x) => x.skimmers)).toEqual([0, 1, 0, 1]);
    expect(r[0]!.broken).toBeCloseTo(150 + 0.003);
    expect(r[1]!.broken).toBeCloseTo(0.003);
    expect(r[3]!.broken).toBe(0);
  });

  it("property: stronger controls never let skimming run longer, and reviewing never allowlists a skimmer", () => {
    for (let seed = 0; seed < 5; seed++) {
      const ps = pages(mulberry32(seed), 500);
      const pr = PROTECT.map((p) => protect(ps, p));
      for (let i = 1; i < pr.length; i++) expect(pr[i]!.skimDays).toBeLessThanOrEqual(pr[i - 1]!.skimDays);
      expect(pr[3]!.broken).toBe(0);
      const is = incidents(mulberry32(seed + 1), 500);
      const d = DETECT.map((p) => detect(is, p));
      expect(d[1]!.missed).toBeLessThanOrEqual(d[0]!.missed);
      expect(d[3]!.missed).toBeLessThanOrEqual(Math.min(d[1]!.missed, d[2]!.missed));
      const ms = merchants(mulberry32(seed + 2), 500);
      const ro = ROLLOUT.map((p) => rollout(ms, p));
      expect(ro[2]!.skimmers).toBe(0);
      expect(ro[1]!.broken).toBeLessThanOrEqual(ro[0]!.broken);
      expect(ro[1]!.skimmers).toBe(ro[3]!.skimmers);
    }
  });
});
