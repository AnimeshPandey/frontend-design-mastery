import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("Challenge 1 — tail-based sampling", () => {
  it("keeps every trace with an error and weights the rest", async () => {
    // @ts-expect-error challenge
    const { tailSample } = await import("./frontend-observability.js");
    const rng = mulberry32(4);
    const traces = Array.from({ length: 10_000 }, (_, i) => ({
      id: `t${i}`,
      events: [{ type: "page_view" }, { type: "click", error: i % 100 === 0 }],
    }));
    const kept: { trace: { id: string }; weight: number }[] = tailSample(traces, 0.1, rng);
    const errorIds = traces.filter((t) => t.events.some((e) => e.error)).map((t) => t.id);
    const keptIds = new Set(kept.map((k) => k.trace.id));
    expect(errorIds.every((id) => keptIds.has(id))).toBe(true);
    expect(kept.filter((k) => errorIds.includes(k.trace.id)).every((k) => k.weight === 1)).toBe(true);
    const estimated = kept.reduce((s, k) => s + k.weight, 0);
    expect(Math.abs(estimated - 10_000) / 10_000).toBeLessThan(0.1);
    expect(kept.length).toBeLessThan(1_300);
  });
});

describe("Challenge 2 — batching with backoff", () => {
  it("flushes by size or time, retries with exponential backoff and keeps order", async () => {
    // @ts-expect-error challenge
    const { createBatchSender } = await import("./frontend-observability.js");
    const clock = fakeClock();
    const sent: number[][] = [];
    const results = [false, false, true, true];
    const s = createBatchSender({
      clock,
      maxBatch: 3,
      flushMs: 1_000,
      baseBackoffMs: 500,
      send: (batch: number[]) => {
        sent.push(batch);
        return results.shift() ?? true;
      },
    });
    s.add(1);
    s.add(2);
    s.add(3);
    expect(sent).toEqual([[1, 2, 3]]);
    clock.advance(499);
    expect(sent).toHaveLength(1);
    clock.advance(1);
    expect(sent).toHaveLength(2);
    clock.advance(1_000);
    expect(sent).toEqual([[1, 2, 3], [1, 2, 3], [1, 2, 3]]);
    s.add(4);
    clock.advance(999);
    expect(sent).toHaveLength(3);
    clock.advance(1);
    expect(sent.at(-1)).toEqual([4]);
    expect(s.pending()).toBe(0);
  });
});
