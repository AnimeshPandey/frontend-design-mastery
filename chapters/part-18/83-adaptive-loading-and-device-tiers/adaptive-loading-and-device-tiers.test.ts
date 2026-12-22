import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { NETS, REVISITS, TIERS, decide, evaluate, killed, laterNets, loadMs, revisitRun, visitors } from "./adaptive-loading-and-device-tiers.js";

describe("visitors and pages", () => {
  it("sends Save-Data only with client hints and kills the full page only on 1 GB devices", () => {
    const vs = visitors(mulberry32(1), 2_000);
    expect(vs.every((v) => v.hints || !v.saveData)).toBe(true);
    const at = (tier: number) => ({ tier: TIERS[tier]!, net: NETS[0]!, hints: true, saveData: false });
    expect(killed(at(3), "full")).toBe(true);
    expect(killed(at(2), "full")).toBe(false);
    expect(loadMs(at(0), "lite")).toBeLessThan(loadMs(at(0), "full"));
  });

  it("measures before upgrading, so slow devices and Save-Data stay lite", () => {
    const v = (tier: number, saveData = false) => ({ tier: TIERS[tier]!, net: NETS[0]!, hints: false, saveData });
    expect(decide(v(0), "lite first, upgrade after measuring").upgrade).toBe(true);
    expect(decide(v(2), "lite first, upgrade after measuring").upgrade).toBe(false);
    expect(decide(v(0, true), "lite first, upgrade after measuring").upgrade).toBe(false);
  });

  it("property: lite first never kills a tab and loads as fast as lite for everyone", () => {
    for (let seed = 0; seed < 30; seed++) {
      const vs = visitors(mulberry32(seed), 1_000);
      const lite = evaluate(vs, "lite page for everyone");
      const measured = evaluate(vs, "lite first, upgrade after measuring");
      const hintsLite = evaluate(vs, "client hints; no hints means lite");
      const full = evaluate(vs, "full page for everyone");
      expect(measured.kills + lite.kills + hintsLite.kills).toBe(0);
      expect(measured.p75Ms).toBe(lite.p75Ms);
      expect(measured.richShare).toBeGreaterThan(0);
      expect(full.p75Ms).toBeGreaterThan(lite.p75Ms);
    }
  });
});

describe("revisitRun", () => {
  it("goes wrong both ways when the first visit's network verdict is kept", () => {
    const [g4, g3] = [NETS[0]!, NETS[1]!];
    const vs = [
      { tier: TIERS[0]!, net: g4, hints: true, saveData: false },
      { tier: TIERS[1]!, net: g3, hints: false, saveData: false },
    ];
    expect(laterNets(mulberry32(1), vs, 3).map((n) => n[0])).toEqual([g4, g3]);
    const nets = [[g4, g3, g4], [g3, g4]];
    expect(REVISITS.map((r) => revisitRun(vs, nets, r))).toEqual([
      { richShare: 0.6, fullOnSlow: 0, missed: 0, p75FastMs: 543, p75SlowMs: 2691, meanKB: 1760 },
      { richShare: 0.6, fullOnSlow: 1, missed: 1, p75FastMs: 2724, p75SlowMs: 14691, meanKB: 1680 },
      { richShare: 0.6, fullOnSlow: 0, missed: 0, p75FastMs: 2724, p75SlowMs: 2691, meanKB: 1720 },
    ]);
  });
});
