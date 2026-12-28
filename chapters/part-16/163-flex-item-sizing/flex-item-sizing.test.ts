import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { autoMinimum, naiveLine, resolveLine, type Item } from "./flex-item-sizing.js";

const item = (name: string, basis: number, grow = 0, shrink = 1, min = 0, max?: number): Item => ({ name, basis, grow, shrink, min, max });

describe("resolveLine", () => {
  it("shares spare space by flex-grow", () => {
    expect(resolveLine([item("a", 0, 1), item("b", 0, 3)], 400).sizes).toEqual([100, 300]);
  });
  it("weights shrinking by basis", () => {
    expect(resolveLine([item("a", 400), item("b", 200)], 300).sizes).toEqual([200, 100]);
  });
  it("freezes an item at its minimum and shares again", () => {
    const layout = resolveLine([item("a", 0, 1, 1, 260), item("b", 0, 1), item("c", 0, 1)], 600);
    expect(layout.sizes).toEqual([260, 170, 170]);
    expect(layout.rounds.map((r) => r.frozen)).toEqual([["a"], ["b", "c"]]);
  });
  it("gives back what a max-width refuses", () => {
    expect(resolveLine([item("a", 0, 1, 1, 0, 100), item("b", 0, 1)], 400).sizes).toEqual([100, 300]);
  });
  it("takes only part of the space when the factors add up to less than 1", () => {
    expect(resolveLine([item("a", 0, 0.2), item("b", 0, 0.2)], 100).sizes).toEqual([20, 20]);
  });
  it("leaves room for gaps", () => {
    expect(resolveLine([item("a", 0, 1), item("b", 0, 1)], 108, 8).sizes).toEqual([50, 50]);
  });
});

describe("any row", () => {
  it("property: sizes stay within limits and fill the line unless every item that could flex hit one", () => {
    const rng = mulberry32(1);
    for (let n = 0; n < 2000; n++) {
      const items = Array.from({ length: rng.int(1, 6) }, (_, i) => {
        const min = rng.int(0, 120);
        return item(`i${i}`, rng.int(0, 400), rng.int(1, 3), rng.int(1, 3), min, min + rng.int(0, 400));
      });
      const width = rng.int(50, 900);
      const { sizes } = resolveLine(items, width);
      sizes.forEach((size, i) => {
        expect(size).toBeGreaterThanOrEqual(items[i]!.min! - 1e-6);
        expect(size).toBeLessThanOrEqual(items[i]!.max! + 1e-6);
      });
      const used = sizes.reduce((sum, size) => sum + size, 0);
      if (used > width + 1e-6) sizes.forEach((size, i) => expect(size).toBeCloseTo(items[i]!.min!, 6));
      if (used < width - 1e-6) sizes.forEach((size, i) => expect(size).toBeCloseTo(items[i]!.max!, 6));
    }
  });
});

describe("helpers", () => {
  it("caps the automatic minimum at a specified width or max width", () => {
    expect(autoMinimum(300)).toBe(300);
    expect(autoMinimum(300, 120)).toBe(120);
    expect(autoMinimum(300, undefined, 80)).toBe(80);
  });
  it("splits evenly by factor in the naive model", () => {
    expect(naiveLine([item("a", 400), item("b", 200)], 300)).toEqual([250, 50]);
  });
});
