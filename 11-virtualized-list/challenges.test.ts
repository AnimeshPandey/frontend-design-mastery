/**
 * Challenges for chapter 11.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — variable row heights", () => {
  it("uses estimate then measured heights", async () => {
    // @ts-expect-error challenge export
    const { virtualizeVariable } = await import("./virtualized-list.js");
    const w = virtualizeVariable({
      rowCount: 100,
      estimateHeight: () => 40,
      measurements: new Map([[0, 80], [1, 20]]),
      viewportHeight: 200,
      overscan: 1,
      scrollTop: 0,
    });
    expect(w.start).toBe(0);
    expect(w.end).toBeGreaterThan(2);
    expect(w.totalHeight).toBeGreaterThan(100 * 20);
  });
});

describe("Challenge 2 — horizontal virtualization", () => {
  it("windows columns as well as rows", async () => {
    // @ts-expect-error challenge export
    const { virtualizeGrid } = await import("./virtualized-list.js");
    const g = virtualizeGrid({
      rowCount: 1000,
      columnCount: 1000,
      rowHeight: 24,
      columnWidth: 80,
      viewportWidth: 400,
      viewportHeight: 300,
      overscan: 1,
      scrollLeft: 800,
      scrollTop: 480,
    });
    expect(g.colEnd - g.colStart).toBeLessThan(20);
    expect(g.rowEnd - g.rowStart).toBeLessThan(30);
  });
});
