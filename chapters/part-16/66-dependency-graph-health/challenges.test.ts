import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { addImport, clone, erode, makeCodebase, modulesInCycles, type Graph } from "./dependency-graph-health.js";

describe("Challenge 1 — strongly connected components", () => {
  it("finds every cycle in linear time, without recursion", async () => {
    // @ts-expect-error challenge
    const { stronglyConnected } = await import("./dependency-graph-health.js");
    const g: Graph = { modules: [0, 1, 2, 3, 4].map((id) => ({ id, name: `m${id}`, rank: 0, feature: -1 })), imports: [[1], [2], [0, 3], [4], [3]] };
    expect(stronglyConnected(g)).toEqual([[0, 1, 2], [3, 4]]);
    for (let seed = 0; seed < 10; seed++) {
      const e = clone(makeCodebase(mulberry32(seed)));
      erode(e, mulberry32(seed), 52, 6, 0.15, "none");
      const sccs = stronglyConnected(e) as number[][];
      expect(sccs.reduce((s, c) => s + c.length, 0)).toBe(modulesInCycles(e));
    }
    const n = 100_000;
    const ring: Graph = { modules: Array.from({ length: n }, (_, id) => ({ id, name: `m${id}`, rank: 0, feature: -1 })), imports: Array.from({ length: n }, (_, i) => [(i + 1) % n]) };
    expect((stronglyConnected(ring) as number[][])[0]).toHaveLength(n);
  });
});

describe("Challenge 2 — violation ratchet", () => {
  it("records a baseline once, then fails only on new violations and shrinks as old ones are fixed", async () => {
    // @ts-expect-error challenge
    const { ratchet } = await import("./dependency-graph-health.js");
    const g = clone(makeCodebase(mulberry32(3)));
    erode(g, mulberry32(4), 52, 6, 0.15, "none");
    const first = ratchet(null, g) as { newViolations: string[]; fixed: string[]; baseline: string[] };
    expect([first.newViolations, first.fixed, first.baseline.length > 0]).toEqual([[], [], true]);
    expect(first.baseline).toEqual([...first.baseline].sort());
    const again = ratchet(first.baseline, g);
    expect(again).toEqual({ newViolations: [], fixed: [], baseline: first.baseline });
    const f0 = g.modules.find((m) => m.feature === 0)!;
    const f1 = g.modules.find((m) => m.feature === 1)!;
    addImport(g, f0.id, f1.id, "none");
    expect(ratchet(first.baseline, g).newViolations).toEqual([`${f0.name} -> ${f1.name}`]);
    const [gone] = first.baseline;
    const [from, to] = gone!.split(" -> ").map((n) => g.modules.find((m) => m.name === n)!.id);
    g.imports[from!] = g.imports[from!]!.filter((t) => t !== to);
    const after = ratchet(first.baseline, g);
    expect(after.fixed).toEqual([gone]);
    expect(after.baseline).not.toContain(gone);
    expect(after.baseline).toHaveLength(first.baseline.length - 1);
  });
});
