import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { EVAL_US, POST_MS, STORES, THREADS, dependents, discoveryOrder, edits, precedents, reach, sheet, storage, timing, type Sheet } from "./formula-engines-and-incremental-recalculation.js";

const tiny: Sheet = { deps: [[], [0], [1], [0, 2]], ranges: [[], [], [], []], volatile: [], formulas: [1, 2, 3], assumptions: [0] };

describe("formula engines and incremental recalculation", () => {
  it("builds a sheet whose cells only depend on earlier cells", () => {
    const s = sheet(mulberry32(1));
    expect(s.formulas).toHaveLength(80_000);
    expect(s.volatile).toHaveLength(200);
    expect(s.formulas.filter((f) => precedents(s, f).some((p) => p >= f))).toEqual([]);
  });

  it("evaluating in discovery order leaves a cell computed before one of its inputs", () => {
    const down = dependents(tiny);
    expect(reach(down, [0])).toEqual([1, 2, 3]);
    expect(discoveryOrder(tiny, down, 0)).toEqual({ evals: 3, wrong: 1 });
    expect(discoveryOrder(tiny, down, 1)).toEqual({ evals: 2, wrong: 0 });
  });

  it("keeps input free in a worker and pays a message hop for results", () => {
    expect(timing(100, 80_000, THREADS[0])).toEqual({ blockedMs: (80_000 * EVAL_US) / 1000, visibleMs: (80_000 * EVAL_US) / 1000 });
    expect(timing(100, 80_000, THREADS[1]).blockedMs).toBeCloseTo(0.5);
    expect(timing(100, 80_000, THREADS[2])).toMatchObject({ blockedMs: POST_MS });
    expect(timing(100, 80_000, THREADS[3]).visibleMs).toBeLessThan(timing(100, 80_000, THREADS[2]).visibleMs);
  });

  it("stores expanded ranges as edges, or ranges as nodes that must be checked", () => {
    const s: Sheet = { ...tiny, ranges: [[], [], [], [{ col: 0, from: 0, to: 9 }]] };
    expect(storage(s, [0, 1], STORES[0])).toEqual({ entries: 4 + 10, checks: 0 });
    expect(storage(s, [0, 1], STORES[1])).toEqual({ entries: 4 + 1, checks: 2 });
    expect(storage(s, [0, 1], STORES[2])).toEqual({ entries: 4 + 1, checks: 1 });
  });

  it("property: dirty cells sorted by position are a valid order, and discovery order evaluates the same cells", () => {
    const s = sheet(mulberry32(7));
    const down = dependents(s);
    for (const e of edits(mulberry32(8), s, 15)) {
      const r = reach(down, [e]);
      const at = new Map(r.map((c, i) => [c, i]));
      expect(r.filter((c) => precedents(s, c).some((p) => at.has(p) && at.get(p)! >= at.get(c)!))).toEqual([]);
      const d = discoveryOrder(s, down, e);
      expect(d.evals).toBe(r.length);
      expect(d.wrong).toBeLessThanOrEqual(d.evals);
    }
  });
});
