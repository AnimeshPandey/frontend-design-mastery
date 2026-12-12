import { describe, expect, it } from "vitest";
import { OptimisticQueue, optimismAudit } from "./optimistic-ui.js";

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

describe("optimismAudit", () => {
  it("splits failures into rollbacks seen and ones that land after the person left", () => {
    expect(
      optimismAudit([
        { latencyMs: 100, dwellMs: 500, fails: true },
        { latencyMs: 900, dwellMs: 500, fails: true },
        { latencyMs: 1400, dwellMs: 100, fails: false },
      ]),
    ).toEqual({ savedS: 2, seen: 1, missed: 1 });
  });
});
