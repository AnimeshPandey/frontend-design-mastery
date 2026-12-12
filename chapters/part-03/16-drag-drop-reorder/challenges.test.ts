/**
 * Challenges for chapter 16.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — multi-select reorder", () => {
  it("moves a contiguous selection as a block", async () => {
    // @ts-expect-error challenge export
    const { createMultiReorder } = await import("./drag-drop-reorder.js");
    const ctrl = createMultiReorder(["a", "b", "c", "d", "e"]);
    ctrl.select(["b", "c"]);
    ctrl.moveSelectionTo(4);
    expect([...ctrl.ids]).toEqual(["a", "d", "e", "b", "c"]);
  });
});

describe("Challenge 2 — auto-scroll while dragging", () => {
  it("advances scrollOffset when pointer is in the edge zone", async () => {
    // @ts-expect-error challenge export
    const { createAutoScrollReorder } = await import("./drag-drop-reorder.js");
    const ctrl = createAutoScrollReorder({
      ids: ["a", "b", "c", "d", "e", "f"],
      viewport: 100,
      edge: 20,
    });
    ctrl.beginDrag("a");
    ctrl.pointerY(95);
    ctrl.tick(16);
    expect(ctrl.scrollOffset).toBeGreaterThan(0);
  });
});
