import { describe, expect, it } from "vitest";
import { createDataGridApp } from "./data-grid-app.js";

describe("design 03 data-grid-app", () => {
  it("edit + undo restores cell", () => {
    const grid = createDataGridApp({
      rowCount: 100,
      colCount: 4,
      rowHeight: 24,
      viewportHeight: 240,
      overscan: 2,
    });
    grid.edit(1, 1, "x");
    expect(grid.get(1, 1)).toBe("x");
    grid.undo();
    expect(grid.get(1, 1)).toBe("");
  });

  it("batched redraw forces fewer layouts than interleaved", () => {
    const grid = createDataGridApp({
      rowCount: 100,
      colCount: 4,
      rowHeight: 24,
      viewportHeight: 240,
      overscan: 2,
    });
    expect(grid.redrawBatched(50)).toBeLessThan(grid.redrawInterleaved(50));
  });
});
