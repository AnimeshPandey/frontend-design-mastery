/**
 * Challenges for chapter 10.
 */
import { describe, expect, it } from "vitest";
import { OptimisticQueue } from "./optimistic-ui.js";

describe("Challenge 1 — out-of-order confirm", () => {
  it("confirms older ops without clobbering newer optimistic state", async () => {
    // @ts-expect-error challenge export
    const { OrderedOptimisticQueue } = await import("./optimistic-ui.js");
    const q = new OrderedOptimisticQueue({ n: 0 });
    q.apply("a", { n: 1 });
    q.apply("b", { n: 2 });
    q.confirm("a");
    expect(q.getState()).toEqual({ n: 2 });
    q.confirm("b");
    expect(q.getState()).toEqual({ n: 2 });
  });

  it("keeps a newer confirmed op when an older one fails", async () => {
    // @ts-expect-error challenge export
    const { OrderedOptimisticQueue } = await import("./optimistic-ui.js");
    const q = new OrderedOptimisticQueue({ n: 0 });
    q.apply("a", { n: 1 });
    q.apply("b", { n: 2 });
    q.confirm("b");
    expect(q.rollback("a")).toEqual({ n: 2 });
  });
});

describe("Challenge 2 — conflict merge hook", () => {
  it("merges server payload on confirm via hook", async () => {
    const q = new OptimisticQueue<{ n: number; rev: number }>({ n: 0, rev: 0 });
    q.apply("a", { n: 1, rev: 0 });
    // @ts-expect-error challenge API
    q.confirm("a", {
      server: { n: 1, rev: 5 },
      merge: (local: { n: number; rev: number }, server: { n: number; rev: number }) => ({
        n: local.n,
        rev: server.rev,
      }),
    });
    expect(q.getState()).toEqual({ n: 1, rev: 5 });
  });
});
