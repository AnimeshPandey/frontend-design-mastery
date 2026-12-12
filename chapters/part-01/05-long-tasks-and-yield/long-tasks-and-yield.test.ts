import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";
import {
  budgetTradeoff,
  clockYield,
  processAll,
  processChunked,
} from "./long-tasks-and-yield.js";

describe("processAll / processChunked", () => {
  it("processAll yields zero times", () => {
    const clock = fakeClock();
    const r = processAll([1, 2, 3], (x) => x + 1, clock, 1);
    expect(r.yields).toBe(0);
    expect(r.results).toEqual([2, 3, 4]);
  });

  it("chunked visits each item exactly once (property)", async () => {
    const clock = fakeClock();
    const items = Array.from({ length: 37 }, (_, i) => i);
    const seen: number[] = [];
    const r = await settle(
      clock,
      processChunked(
        items,
        (x) => {
          seen.push(x);
          return x;
        },
        5,
        clock,
        clockYield(clock),
        1,
      ),
      500,
    );
    expect(seen).toEqual(items);
    expect(r.results).toEqual(items);
    expect(r.yields).toBeGreaterThan(0);
    expect(Math.max(...r.taskSpansMs)).toBeLessThanOrEqual(5);
  });
});

describe("budgetTradeoff", () => {
  it("trades total time for shorter waits as the budget shrinks", () => {
    expect(budgetTradeoff(100, 1, 10)).toEqual({ yields: 9, totalMs: 104.5, worstWaitMs: 10, meanWaitMs: 4.8 });
    expect(budgetTradeoff(100, 1, 1000)).toEqual({ yields: 0, totalMs: 100, worstWaitMs: 100, meanWaitMs: 50 });
  });
});
