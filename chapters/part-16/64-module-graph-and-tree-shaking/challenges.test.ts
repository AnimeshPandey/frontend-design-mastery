import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import type { Mod } from "./module-graph-and-tree-shaking.js";

const mod = (id: string, ...deps: string[]): Mod => ({ id, size: 1, exports: [], sideEffects: true, imports: deps.map((from) => ({ from, names: [] })) });

describe("Challenge 1 — evaluation order and cycles", () => {
  it("evaluates dependencies first and reports imports that close a cycle", async () => {
    // @ts-expect-error challenge
    const { evaluationOrder } = await import("./module-graph-and-tree-shaking.js");
    expect(evaluationOrder([mod("a", "b", "c"), mod("b", "d"), mod("c", "d"), mod("d")], "a")).toEqual({ order: ["d", "b", "c", "a"], backEdges: [] });
    expect(evaluationOrder([mod("a", "b"), mod("b", "c"), mod("c", "a")], "a")).toEqual({ order: ["c", "b", "a"], backEdges: [["c", "a"]] });
    for (let seed = 0; seed < 50; seed++) {
      const rng = mulberry32(seed);
      const ids = Array.from({ length: 20 }, (_, i) => `m${i}`);
      const mods = ids.map((id) => mod(id, ...Array.from({ length: rng.int(0, 3) }, () => ids[rng.int(0, 19)]!)));
      const { order, backEdges } = evaluationOrder(mods, "m0") as { order: string[]; backEdges: [string, string][] };
      expect(new Set(order).size).toBe(order.length);
      const at = new Map(order.map((id, i) => [id, i]));
      for (const m of mods) {
        if (!at.has(m.id)) continue;
        for (const { from } of m.imports) {
          const back = backEdges.some(([a, b]) => a === m.id && b === from);
          expect(back || at.get(from)! < at.get(m.id)!).toBe(true);
        }
      }
    }
  });
});

describe("Challenge 2 — statement-level shaking with pure annotations", () => {
  it("keeps side effects and what they or the used exports need, nothing else", async () => {
    // @ts-expect-error challenge
    const { shake } = await import("./module-graph-and-tree-shaking.js");
    const stmts = [
      { declares: "a", uses: ["make"], pure: false },
      { declares: "b", uses: ["make"], pure: true },
      { declares: "make", uses: [], pure: true },
      { declares: "c", uses: ["b"], pure: true },
      { uses: [], pure: false },
      { declares: "d", uses: [], pure: true },
    ];
    expect(shake(stmts, [])).toEqual([0, 2, 4]);
    expect(shake(stmts, ["c"])).toEqual([0, 1, 2, 3, 4]);
    expect(shake(stmts, ["d"])).toEqual([0, 2, 4, 5]);
    expect(shake(stmts.map((s) => ({ ...s, pure: true })), ["c"])).toEqual([1, 2, 3]);
  });
});
