import { describe, expect, it } from "vitest";
import {
  cls,
  createImageSlot,
  layoutShiftScore,
} from "./images-and-cls.js";
import { mulberry32 } from "../../../lib/rng.js";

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

describe("property: shift scores", () => {
  const viewport = { width: 400, height: 800 };
  it("are between 0 and 1, symmetric, 0 for no movement, and 0 when the slot reserves its size", () => {
    for (let seed = 0; seed < 500; seed++) {
      const rng = mulberry32(seed);
      const rect = () => ({ x: rng.int(0, 400), y: rng.int(0, 800), width: rng.int(0, 400), height: rng.int(0, 600) });
      const a = rect();
      const b = rect();
      const s = layoutShiftScore(a, b, viewport);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
      expect(layoutShiftScore(b, a, viewport)).toBeCloseTo(s, 12);
      expect(layoutShiftScore(a, a, viewport)).toBe(0);
      const slot = createImageSlot({ x: a.x, y: a.y, width: rng.int(1, 400), height: rng.int(1, 400), viewport });
      expect(slot.load(rng.int(1, 4000), rng.int(1, 4000)).shift).toBe(0);
    }
  });
});

describe("cls", () => {
  const at = (t: number, score: number, afterInput = false) => ({ at: t, score, afterInput, source: "x" });

  it("takes the worst burst and ignores shifts right after input", () => {
    expect(cls([at(0, 0.1), at(500, 0.2), at(2000, 0.25), at(2100, 0.3, true)])).toBeCloseTo(0.3);
  });

  it("closes a burst after 5 s even when shifts keep coming", () => {
    expect(cls(Array.from({ length: 7 }, (_, i) => at(i * 900, 0.1)))).toBeCloseTo(0.6);
  });
});
