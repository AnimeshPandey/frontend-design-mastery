import { describe, expect, it } from "vitest";
import {
  cumulativeLayoutShift,
  interactionToNextPaint,
  largestContentfulPaint,
} from "./web-vitals.js";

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
