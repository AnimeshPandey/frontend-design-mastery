import { describe, expect, it } from "vitest";

describe("Challenge 1 — batched writes", () => {
  it("runs an effect once for two writes inside batch, nested batches flush at the outermost", async () => {
    // @ts-expect-error challenge
    const { createBatchingGraph } = await import("./reactivity-models.js");
    const g = createBatchingGraph();
    const a = g.signal(1);
    const b = g.signal(2);
    const seen: number[] = [];
    g.effect(() => void seen.push(a.get() + b.get()));
    g.batch(() => {
      a.set(10);
      g.batch(() => b.set(20));
      expect(seen).toEqual([3]);
    });
    expect(seen).toEqual([3, 30]);
  });
});

describe("Challenge 2 — owner scopes", () => {
  it("disposing a scope stops its effects and drops their subscriptions", async () => {
    // @ts-expect-error challenge
    const { createScopedGraph } = await import("./reactivity-models.js");
    const g = createScopedGraph();
    const s = g.signal(0);
    let runs = 0;
    const dispose = g.scope(() => {
      g.effect(() => {
        s.get();
        runs++;
      });
      g.effect(() => {
        s.get();
        runs++;
      });
    });
    s.set(1);
    expect(runs).toBe(4);
    dispose();
    s.set(2);
    expect(runs).toBe(4);
    expect(g.subscribers(s)).toBe(0);
  });
});
