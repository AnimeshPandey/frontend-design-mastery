import { describe, expect, it } from "vitest";
import { mulberry32 } from "../lib/rng.js";
import { virtualize } from "./virtualized-list.js";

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
