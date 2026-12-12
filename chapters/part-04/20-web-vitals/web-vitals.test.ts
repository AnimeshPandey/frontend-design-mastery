import { describe, expect, it } from "vitest";
import {
  cumulativeLayoutShift,
  INP_VIEWS,
  inpOf,
  inpReport,
  interactionToNextPaint,
  largestContentfulPaint,
} from "./web-vitals.js";
import { mulberry32 } from "../../../lib/rng.js";
import type { TraceEvent } from "./web-vitals.js";

describe("web vitals models", () => {
  it("LCP picks the largest paint element", () => {
    const r = largestContentfulPaint({
      events: [
        { type: "paint", atMs: 100, elementId: "a", size: 10 },
        { type: "paint", atMs: 200, elementId: "b", size: 99 },
      ],
    });
    expect(r.elementId).toBe("b");
    expect(r.lcpMs).toBe(200);
  });

  it("INP rises when a long task overlaps an interaction", () => {
    const base = interactionToNextPaint({
      events: [{ type: "interaction", atMs: 100, durationMs: 50 }],
    });
    const bad = interactionToNextPaint({
      events: [
        { type: "interaction", atMs: 100, durationMs: 50 },
        { type: "long-task", atMs: 90, durationMs: 200 },
      ],
    });
    expect(bad).toBeGreaterThan(base);
  });

  it("CLS sums shift scores", () => {
    expect(
      cumulativeLayoutShift({
        events: [
          { type: "shift", atMs: 1, score: 0.1 },
          { type: "shift", atMs: 2, score: 0.2 },
        ],
      }),
    ).toBeCloseTo(0.3);
  });
});

describe("property: metrics respond only to the events they measure", () => {
  it("LCP is the largest paint, a shift adds exactly its score, a long task never lowers INP", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const events: TraceEvent[] = [];
      for (let k = rng.int(1, 20); k > 0; k--) {
        const atMs = rng.int(0, 5_000);
        const kind = rng.int(0, 3);
        if (kind === 0) events.push({ type: "paint", atMs, elementId: `e${k}`, size: rng.int(1, 10_000) });
        else if (kind === 1) events.push({ type: "long-task", atMs, durationMs: rng.int(50, 400) });
        else if (kind === 2) events.push({ type: "shift", atMs, score: rng.int(0, 100) / 1_000 });
        else events.push({ type: "interaction", atMs, durationMs: rng.int(10, 300) });
      }
      const trace = { events };
      const paints = events.filter((e) => e.type === "paint");
      const lcp = largestContentfulPaint(trace);
      if (paints.length) expect(lcp.size).toBe(Math.max(...paints.map((p) => p.size)));
      else expect(lcp.elementId).toBeNull();
      const extra = rng.int(1, 100) / 1_000;
      expect(cumulativeLayoutShift({ events: [...events, { type: "shift", atMs: 0, score: extra }] })).toBeCloseTo(cumulativeLayoutShift(trace) + extra, 12);
      const inp = interactionToNextPaint(trace);
      for (const e of events) if (e.type === "interaction") expect(inp).toBeGreaterThanOrEqual(e.durationMs);
      expect(interactionToNextPaint({ events: [...events, { type: "long-task", atMs: rng.int(0, 5_000), durationMs: 200 }] })).toBeGreaterThanOrEqual(inp);
      expect(largestContentfulPaint({ events: [...events, { type: "shift", atMs: 1, score: 0.5 }] })).toEqual(lcp);
    }
  });
});

describe("inpReport", () => {
  it("skips one slow interaction per 50 within a visit", () => {
    expect(inpOf(Array.from({ length: 120 }, (_, i) => i + 1))).toBe(118);
    expect(inpOf([5, 9, 3])).toBe(9);
  });

  it("reports the lab figure, the mean, or a p75 across visits", () => {
    const visits = [
      { cpu: 1, latencies: [50, 300] },
      { cpu: 6, latencies: [100] },
      { cpu: 1, latencies: [40] },
      { cpu: 2.5, latencies: [200, 80] },
    ];
    expect(INP_VIEWS.map((v) => inpReport(visits, v))).toEqual([100, 128, 200, 200]);
  });
});
