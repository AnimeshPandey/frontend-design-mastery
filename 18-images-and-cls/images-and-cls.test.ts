import { describe, expect, it } from "vitest";
import {
  createImageSlot,
  layoutShiftScore,
} from "./images-and-cls.js";

describe("images and CLS", () => {
  const viewport = { width: 400, height: 800 };

  it("reserved aspect box → zero shift on load", () => {
    const slot = createImageSlot({
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      viewport,
    });
    const { shift } = slot.load(2000, 1000);
    expect(shift).toBe(0);
  });

  it("unsized load produces positive CLS", () => {
    const slot = createImageSlot({ x: 0, y: 0, viewport });
    const { shift } = slot.load(400, 300);
    expect(shift).toBeGreaterThan(0);
  });

  it("identical rects score 0", () => {
    const r = { x: 0, y: 0, width: 10, height: 10 };
    expect(layoutShiftScore(r, r, viewport)).toBe(0);
  });
});
