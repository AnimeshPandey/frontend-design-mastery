import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { flipPoint, isOneWay, randomMatrix, review, reweight, winner } from "./decision-frameworks-and-adrs.js";

describe("weighted matrix", () => {
  it("keeps weights summing to one when one moves", () => {
    const w = reweight([0.3, 0.25, 0.15, 0.15, 0.15], 1, 0.1);
    expect(w[1]).toBeCloseTo(0.35, 12);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });

  it("property: the winner holds just short of the flip point and changes just past it", () => {
    let checked = 0;
    for (let seed = 0; seed < 200; seed++) {
      const { m, w } = randomMatrix(mulberry32(seed), 4, 5);
      const top = winner(m, w);
      w.forEach((wj, j) => {
        const f = flipPoint(m, w, j);
        if (!f) {
          expect(winner(m, reweight(w, j, -wj * 0.999))).toBe(top);
          expect(winner(m, reweight(w, j, (1 - wj) * 0.999))).toBe(top);
          return;
        }
        if (Math.abs(f.delta) < 1e-6 || wj + f.delta * 1.001 < 0 || wj + f.delta * 1.001 > 1) return;
        expect(winner(m, reweight(w, j, f.delta * 0.999))).toBe(top);
        expect(winner(m, reweight(w, j, f.delta * 1.001))).not.toBe(top);
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(200);
  });
});

describe("doors", () => {
  it("treats anything slow to undo or shared across teams as a one-way door", () => {
    expect(isOneWay({ name: "a", undoWeeks: 1.5, teams: 1 })).toBe(false);
    expect(isOneWay({ name: "b", undoWeeks: 2, teams: 1 })).toBe(true);
    expect(isOneWay({ name: "c", undoWeeks: 0.1, teams: 2 })).toBe(true);
    const ds = [
      { name: "x", undoWeeks: 10, teams: 3 },
      { name: "y", undoWeeks: 0.5, teams: 1 },
    ];
    expect(review(ds, "review depth by door type")).toEqual({ hours: 17, waitDays: 7, reworkWeeks: 10 * 0.1 + 0.5 * 0.3, underReviewed: 0 });
    expect(review(ds, "light review for every decision").underReviewed).toBe(1);
  });
});
