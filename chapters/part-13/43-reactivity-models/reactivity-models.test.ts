import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  childrenOf,
  createEagerGraph,
  createSignalGraph,
  digest,
  memoRender,
  pathTo,
  topDownRender,
  type Computed,
  type Graph,
  type Signal,
} from "./reactivity-models.js";

function diamond(graph: Graph) {
  const a = graph.signal(1);
  const b = graph.computed(() => a.get() * 2);
  const c = graph.computed(() => a.get() + 1);
  const d = graph.computed(() => b.get() + c.get());
  const seen: number[] = [];
  graph.effect(() => void seen.push(d.get()));
  graph.resetStats();
  a.set(2);
  return { seen, stats: graph.stats() };
}

describe("tree models", () => {
  const tree = { size: 1000, branching: 3 };

  it("top-down render visits every component", () => {
    expect(topDownRender(tree).renders).toBe(1000);
  });

  it("memoized render follows the path to the change", () => {
    const path = pathTo(tree, 999);
    expect(path[0]).toBe(0);
    expect(path.at(-1)).toBe(999);
    for (let i = 1; i < path.length; i++) expect(childrenOf(tree, path[i - 1]!)).toContain(path[i]);
    expect(memoRender(tree, 999).renders).toBe(path.length);
  });
});

describe("digest", () => {
  it("one change costs two full passes", () => {
    const before = [1, 2, 3, 4];
    expect(digest(before, [1, 2, 9, 4])).toEqual({ evaluations: 8, passes: 2 });
  });

  it("listeners that write earlier watchers add a pass each", () => {
    const before = [0, 0, 0, 0];
    const r = digest(before, [0, 0, 0, 1], { cascade: new Map([[3, 2], [2, 1], [1, 0]]) });
    expect(r.passes).toBe(5);
  });

  it("a write cycle hits the TTL", () => {
    expect(() => digest([0, 0], [1, 0], { cascade: new Map([[0, 1], [1, 0]]), ttl: 10 })).toThrow(/10 passes/);
  });
});

describe("signal graph", () => {
  it("one write runs only the effect that reads it", () => {
    const g = createSignalGraph();
    const cells = Array.from({ length: 50 }, (_, i) => g.signal(i));
    cells.forEach((cell) => g.effect(() => void cell.get()));
    g.resetStats();
    cells[7]!.set(-1);
    expect(g.stats().effectRuns).toBe(1);
  });

  it("recomputes a diamond once with no glitch", () => {
    const { seen, stats } = diamond(createSignalGraph());
    expect(stats.recomputes).toBe(3);
    expect(seen).toEqual([4, 7]);
  });

  it("eager push recomputes twice and shows a glitch", () => {
    const { seen, stats } = diamond(createEagerGraph());
    expect(stats.recomputes).toBe(4);
    expect(seen).toEqual([4, 6, 7]);
  });

  it("drops dependencies a computed no longer reads", () => {
    const g = createSignalGraph();
    const useX = g.signal(true);
    const x = g.signal(1);
    const y = g.signal(10);
    const pick = g.computed(() => (useX.get() ? x.get() : y.get()));
    g.effect(() => void pick.get());
    useX.set(false);
    g.resetStats();
    x.set(2);
    expect(g.stats()).toEqual({ recomputes: 0, effectRuns: 0 });
  });

  it("a disposed effect stops running", () => {
    const g = createSignalGraph();
    const s = g.signal(0);
    let runs = 0;
    const dispose = g.effect(() => {
      s.get();
      runs++;
    });
    dispose();
    s.set(1);
    expect(runs).toBe(1);
  });

  it("property: random DAGs stay consistent and recompute each node at most once per write", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = mulberry32(seed);
      const g = createSignalGraph();
      const sources: Signal<number>[] = Array.from({ length: 4 }, () => g.signal(rng.int(0, 9)));
      const defs: number[][] = [];
      const nodes: Computed<number>[] = [];
      const read = (j: number): number =>
        j < sources.length ? sources[j]!.get() : nodes[j - sources.length]!.get();
      const reference = (j: number): number =>
        j < sources.length ? sources[j]!.peek() : defs[j - sources.length]!.reduce((s, k) => s + reference(k), 1);
      for (let n = 0; n < 12; n++) {
        const upTo = sources.length + n;
        const deps = [...new Set([rng.int(0, upTo - 1), rng.int(0, upTo - 1)])];
        defs.push(deps);
        nodes.push(g.computed(() => deps.reduce((s, k) => s + read(k), 1)));
      }
      let glitches = 0;
      g.effect(() => {
        const last = sources.length + nodes.length - 1;
        if (read(last) !== reference(last)) glitches++;
      });
      for (let step = 0; step < 25; step++) {
        g.resetStats();
        sources[rng.int(0, sources.length - 1)]!.set(rng.int(0, 99));
        expect(g.stats().recomputes).toBeLessThanOrEqual(nodes.length);
        nodes.forEach((node, k) => expect(node.get()).toBe(reference(sources.length + k)));
      }
      expect(glitches).toBe(0);
    }
  });
});
