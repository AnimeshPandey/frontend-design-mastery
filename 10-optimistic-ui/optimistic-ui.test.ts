import { describe, expect, it } from "vitest";
import { OptimisticQueue } from "./optimistic-ui.js";

describe("OptimisticQueue", () => {
  it("apply updates state immediately; confirm keeps it", () => {
    const q = new OptimisticQueue({ n: 0 });
    q.apply("a", { n: 1 });
    expect(q.getState()).toEqual({ n: 1 });
    q.confirm("a");
    expect(q.getState()).toEqual({ n: 1 });
    expect(q.pendingIds()).toEqual([]);
  });

  it("rollback restores exact pre-apply snapshot (property)", () => {
    const initials = [{ x: 1 }, { x: 0, nested: { a: [1, 2] } }, { ok: true, n: 42 }];
    for (const initial of initials) {
      const q = new OptimisticQueue(initial);
      const before = q.getState();
      q.apply("op", { ...initial, touched: true } as typeof initial & { touched: boolean });
      const rolled = q.rollback("op");
      expect(rolled).toEqual(before);
      expect(q.pendingIds()).toEqual([]);
    }
  });
});
