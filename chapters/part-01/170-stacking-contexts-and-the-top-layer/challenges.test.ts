import { describe, expect, it } from "vitest";

const tree = {
  name: "root",
  children: [
    {
      name: "header",
      position: "sticky" as const,
      children: [
        { name: "menu", position: "absolute" as const, zIndex: 50 },
        { name: "tip", position: "absolute" as const, zIndex: 60 },
      ],
    },
    {
      name: "main",
      children: [
        { name: "card", position: "relative" as const, zIndex: 1, children: [{ name: "badge", zIndex: 3 }] },
        { name: "note", zIndex: 2, opacity: 0.5 },
      ],
    },
  ],
};

describe("Challenge 1: find the two boxes whose order decides it", () => {
  it("returns the box on each side that sits directly in the shared context", async () => {
    // @ts-expect-error challenge
    const { deciders } = await import("./stacking-contexts-and-the-top-layer.js");
    expect(deciders(tree, "menu", "badge")).toEqual(["header", "card"]);
    expect(deciders(tree, "badge", "note")).toEqual(["card", "note"]);
    expect(deciders(tree, "menu", "tip")).toEqual(["menu", "tip"]);
    expect(deciders(tree, "menu", "header")).toEqual(["menu", "header"]);
  });
});

describe("Challenge 2: find the z-index values that do nothing", () => {
  it("lists boxes whose z-index has no effect, in document order", async () => {
    // @ts-expect-error challenge
    const { deadZIndexes } = await import("./stacking-contexts-and-the-top-layer.js");
    expect(deadZIndexes(tree)).toEqual(["badge", "note"]);
    expect(deadZIndexes({ name: "root", children: [{ name: "a", position: "fixed", zIndex: 1 }] })).toEqual([]);
  });
});
