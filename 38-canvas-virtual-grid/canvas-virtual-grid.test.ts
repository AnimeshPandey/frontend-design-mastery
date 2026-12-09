import { describe, expect, it } from "vitest";
import { hitTest, windowGrid } from "./canvas-virtual-grid.js";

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
