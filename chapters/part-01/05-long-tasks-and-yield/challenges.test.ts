/**
 * Challenges for chapter 05.
 */
import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";

describe("Challenge 1 — scheduler.yield model", () => {
  it("yields with a continuable priority hint", async () => {
    const clock = fakeClock();
    // @ts-expect-error challenge export
    const { processWithSchedulerYield } = await import("./long-tasks-and-yield.js");
    const r = await settle(
      clock,
      processWithSchedulerYield([1, 2, 3, 4], (x: number) => x, 2, clock),
      100,
    );
    expect(r.yields).toBeGreaterThan(0);
    expect(r.results).toEqual([1, 2, 3, 4]);
  });
});

describe("Challenge 2 — priority queue of chunks", () => {
  it("runs high-priority chunks before low", async () => {
    // @ts-expect-error challenge export
    const { PriorityChunkQueue } = await import("./long-tasks-and-yield.js");
    const q = new PriorityChunkQueue();
    const order: string[] = [];
    q.enqueue("low", 0, () => order.push("low"));
    q.enqueue("high", 10, () => order.push("high"));
    q.runNext();
    q.runNext();
    expect(order).toEqual(["high", "low"]);
  });
});
