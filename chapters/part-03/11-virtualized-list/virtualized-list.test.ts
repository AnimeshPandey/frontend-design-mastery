import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { OVERSCANS, fling, virtualize } from "./virtualized-list.js";

describe("virtualize", () => {
  it("keeps rendered count near viewport size, not rowCount", () => {
    const w = virtualize({
      rowCount: 50_000,
      rowHeight: 36,
      viewportHeight: 600,
      overscan: 3,
      scrollTop: 0,
    });
    expect(w.visibleCount).toBeLessThan(40);
    expect(w.totalHeight).toBe(50_000 * 36);
  });

  it("covers the viewport for random scroll positions (property)", () => {
    const rng = mulberry32(7);
    const rowHeight = 20;
    const viewportHeight = 400;
    const rowCount = 5_000;
    for (let i = 0; i < 100; i++) {
      const scrollTop = rng.int(0, rowCount * rowHeight);
      const w = virtualize({
        rowCount,
        rowHeight,
        viewportHeight,
        overscan: 2,
        scrollTop,
      });
      const firstVisible = Math.floor(
        Math.min(scrollTop, Math.max(0, rowCount * rowHeight - viewportHeight)) /
          rowHeight,
      );
      const lastVisible = firstVisible + Math.ceil(viewportHeight / rowHeight);
      expect(w.start).toBeLessThanOrEqual(firstVisible);
      expect(w.end).toBeGreaterThanOrEqual(Math.min(rowCount, lastVisible));
    }
  });
});

describe("fling", () => {
  it("shows blank rows when the lagging window has no overscan to cover the scroll", () => {
    expect(fling(OVERSCANS[0], 30, 0.5, 10, 20)).toEqual({ rows: 2.6, frames: 5, blankFrames: 3, worstBlank: 2 });
    expect(fling(OVERSCANS[1], 30, 0.5, 10, 20)).toEqual({ rows: 8, frames: 5, blankFrames: 0, worstBlank: 0 });
  });
});
