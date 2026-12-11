import { describe, expect, it } from "vitest";

const map = (box: { left: number; top: number; width: number; height: number }, t: { translateX: number; translateY: number; scaleX: number; scaleY: number }, origin: [number, number]) => {
  const ox = box.left + origin[0] * box.width;
  const oy = box.top + origin[1] * box.height;
  return {
    left: ox + (box.left - ox) * t.scaleX + t.translateX,
    top: oy + (box.top - oy) * t.scaleY + t.translateY,
    width: box.width * t.scaleX,
    height: box.height * t.scaleY,
  };
};

describe("Challenge 1 — FLIP with transform-origin", () => {
  it("returns the transform that maps the last box onto the first for any origin", async () => {
    // @ts-expect-error challenge
    const { flipTransform } = await import("./animation-pipeline.js");
    const first = { left: 40, top: 60, width: 120, height: 80 };
    const last = { left: 400, top: 100, width: 240, height: 40 };
    for (const origin of [[0, 0], [0.5, 0.5], [1, 0], [0.25, 0.75]] as [number, number][]) {
      const got = map(last, flipTransform(first, last, origin), origin);
      for (const k of ["left", "top", "width", "height"] as const) expect(got[k]).toBeCloseTo(first[k], 9);
    }
    const centre = flipTransform(first, last, [0.5, 0.5]);
    expect([centre.scaleX, centre.scaleY]).toEqual([0.5, 2]);
    const empty = flipTransform(first, { left: 0, top: 0, width: 0, height: 10 }, [0, 0]);
    expect(empty.scaleX).toBe(1);
    expect(Number.isFinite(empty.translateX)).toBe(true);
  });
});

describe("Challenge 2 — exact spring step", () => {
  it("gives the same position for one large step as for many small ones, in every damping regime", async () => {
    // @ts-expect-error challenge
    const { springStep } = await import("./animation-pipeline.js");
    for (const [k, c] of [[170, 10], [100, 20], [100, 40]]) {
      let one = { x: 0, v: 0 };
      one = springStep(one, 0.5, { stiffness: k, damping: c, target: 1 });
      let many = { x: 0, v: 0 };
      for (let i = 0; i < 500; i++) many = springStep(many, 0.001, { stiffness: k, damping: c, target: 1 });
      expect(one.x).toBeCloseTo(many.x, 9);
      expect(one.v).toBeCloseTo(many.v, 9);
      const settled = springStep({ x: 0, v: 0 }, 10, { stiffness: k, damping: c, target: 1 });
      expect(settled.x).toBeCloseTo(1, 6);
    }
    expect(springStep({ x: 3, v: 0 }, 0, { stiffness: 100, damping: 20, target: 1 })).toEqual({ x: 3, v: 0 });
    const huge = springStep({ x: 0, v: 0 }, 1_000, { stiffness: 170, damping: 26, target: 1 });
    expect(huge.x).toBeCloseTo(1, 9);
  });
});
