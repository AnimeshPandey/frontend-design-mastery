import { describe, expect, it } from "vitest";
import { mulberry32 } from "../lib/rng.js";
import {
  createReorderController,
  isPermutation,
} from "./drag-drop-reorder.js";

describe("ReorderController", () => {
  it("drag reorder is a permutation of ids", () => {
    const ids = ["a", "b", "c", "d", "e"];
    const ctrl = createReorderController(ids);
    ctrl.beginDrag("a");
    ctrl.hoverAt(4);
    ctrl.drop();
    expect(isPermutation(ids, ctrl.ids)).toBe(true);
    expect(ctrl.ids[4]).toBe("a");
  });

  it("cancel leaves order unchanged", () => {
    const ids = ["x", "y", "z"];
    const ctrl = createReorderController(ids);
    ctrl.beginDrag("y");
    ctrl.hoverAt(0);
    ctrl.cancel();
    expect([...ctrl.ids]).toEqual(ids);
  });

  it("keyboard moves are permutations (property)", () => {
    const rng = mulberry32(9);
    const base = ["0", "1", "2", "3", "4", "5"];
    const ctrl = createReorderController(base);
    for (let i = 0; i < 50; i++) {
      const id = base[rng.int(0, base.length - 1)]!;
      ctrl.moveWithKeyboard(id, rng.next() < 0.5 ? -1 : 1);
      expect(isPermutation(base, ctrl.ids)).toBe(true);
    }
  });
});
