import { describe, expect, it } from "vitest";
import { SCROLL_PAINTS, hitTest, scrollRun, windowGrid } from "./canvas-virtual-grid.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("canvas virtual grid", () => {
  it("drawCalls << total cells", () => {
    const w = windowGrid({
      rows: 1000,
      cols: 100,
      cellW: 10,
      cellH: 10,
      viewportW: 100,
      viewportH: 100,
      scrollX: 0,
      scrollY: 0,
      overscan: 0,
    });
    expect(w.domNodesIfMounted).toBe(100_000);
    expect(w.drawCalls).toBeLessThan(200);
  });

  it("hit-test finds cell id", () => {
    const input = {
      rows: 100,
      cols: 100,
      cellW: 10,
      cellH: 10,
      viewportW: 50,
      viewportH: 50,
      scrollX: 20,
      scrollY: 30,
    };
    const hit = hitTest(input, 5, 5);
    expect(hit?.id).toBe("3:2");
  });
});

describe("property: the window covers the viewport", () => {
  it("every cell visible at any scroll position is drawn, and a hit inside the viewport lands in the window", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const input = { rows: rng.int(1, 5_000), cols: rng.int(1, 500), cellW: rng.int(20, 200), cellH: rng.int(16, 60), viewportW: rng.int(200, 1_600), viewportH: rng.int(200, 1_000), scrollX: 0, scrollY: 0, overscan: rng.int(0, 3) };
      input.scrollX = rng.int(0, Math.max(0, input.cols * input.cellW - input.viewportW));
      input.scrollY = rng.int(0, Math.max(0, input.rows * input.cellH - input.viewportH));
      const w = windowGrid(input);
      const firstRow = Math.floor(input.scrollY / input.cellH);
      const lastRow = Math.min(input.rows - 1, Math.floor((input.scrollY + input.viewportH - 1) / input.cellH));
      const firstCol = Math.floor(input.scrollX / input.cellW);
      const lastCol = Math.min(input.cols - 1, Math.floor((input.scrollX + input.viewportW - 1) / input.cellW));
      expect(w.rowStart).toBeLessThanOrEqual(firstRow);
      expect(w.rowEnd).toBeGreaterThan(lastRow);
      expect(w.colStart).toBeLessThanOrEqual(firstCol);
      expect(w.colEnd).toBeGreaterThan(lastCol);
      expect(w.drawCalls).toBeLessThanOrEqual(input.rows * input.cols);
      const hit = hitTest(input, rng.int(0, input.viewportW - 1), rng.int(0, input.viewportH - 1));
      if (hit) {
        expect(hit.row).toBeGreaterThanOrEqual(w.rowStart);
        expect(hit.row).toBeLessThan(w.rowEnd);
        expect(hit.col).toBeGreaterThanOrEqual(w.colStart);
        expect(hit.col).toBeLessThan(w.colEnd);
      }
    }
  });
});

describe("scrollRun", () => {
  it("counts draws per scrolling frame for full redraw, copy and strip, and tiles", () => {
    expect(SCROLL_PAINTS.map((p) => scrollRun([24, 24, 300, 0, -48], p))).toEqual([
      { frames: 4, meanDraws: 255, p95Draws: 260, maxDraws: 260, memMB: 7.3 },
      { frames: 4, meanDraws: 46, p95Draws: 131, maxDraws: 131, memMB: 7.3 },
      { frames: 4, meanDraws: 192, p95Draws: 556, maxDraws: 556, memMB: 16 },
    ]);
  });
});
