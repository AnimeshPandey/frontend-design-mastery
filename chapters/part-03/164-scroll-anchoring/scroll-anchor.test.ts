import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { Offsets, anchorAt, prepend, scrollTopFor, scrollUp } from "./scroll-anchor.js";

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

describe("164 scroll anchoring", () => {
  it("property: offsets match a plain prefix sum after any run of updates", () => {
    const rng = mulberry32(1);
    for (let round = 0; round < 200; round++) {
      const heights = Array.from({ length: 1 + rng.int(0, 40) }, () => 1 + rng.int(0, 200));
      const offsets = new Offsets(heights);
      for (let n = 0; n < 20; n++) {
        const i = rng.int(0, heights.length - 1);
        heights[i] = 1 + rng.int(0, 200);
        offsets.set(i, heights[i]!);
      }
      expect(offsets.total()).toBe(sum(heights));
      for (let i = 0; i < heights.length; i++) {
        const top = sum(heights.slice(0, i));
        expect(offsets.offsetOf(i)).toBe(top);
        expect(offsets.indexAt(top)).toBe(i);
        expect(offsets.indexAt(top + heights[i]! - 1)).toBe(i);
      }
    }
  });

  it("clamps positions outside the list", () => {
    const offsets = new Offsets([10, 20, 30]);
    expect(offsets.indexAt(-5)).toBe(0);
    expect(offsets.indexAt(1000)).toBe(2);
  });

  it("puts the reader back on the same row and the same place in it", () => {
    const keys = ["a", "b", "c"];
    const offsets = new Offsets([100, 100, 100]);
    const anchor = anchorAt(keys, offsets, 130);
    expect(anchor).toEqual({ key: "b", offset: 30 });
    offsets.set(0, 250);
    expect(scrollTopFor(keys, offsets, anchor)).toBe(280);
  });

  it("moves the text when the pixel is kept and not when the row is kept", () => {
    const real = Array.from({ length: 200 }, (_, i) => 40 + (i % 5) * 40);
    const options = { estimate: 60, viewport: 600, overscan: 3, step: 300, steps: 10 };
    expect(scrollUp(real, "keep the row", options)).toEqual({ jumps: 0, moved: 0, worst: 0 });
    expect(scrollUp(real, "keep the pixel", options).moved).toBeGreaterThan(0);
  });

  it("keeps the message at the top when older ones arrive", () => {
    const keys = ["m0", "m1", "m2", "m3"];
    expect(prepend(keys, ["x", "y"], 120, 60, "keep the row")).toBe("m2");
    expect(prepend(keys, ["x", "y"], 120, 60, "keep the pixel")).toBe("m0");
  });
});
