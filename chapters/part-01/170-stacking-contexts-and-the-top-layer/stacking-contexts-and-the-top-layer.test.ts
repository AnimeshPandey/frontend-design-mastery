import { describe, expect, it } from "vitest";
import { randomTree } from "./random-tree.js";
import { contextReason, contextsAround, isAbove, paintOrder, type Box } from "./stacking-contexts-and-the-top-layer.js";

const names = (box: Box): string[] => [box.name, ...(box.children ?? []).flatMap(names)];
const all = (box: Box): Box[] => [box, ...(box.children ?? []).flatMap(all)];

describe("stacking contexts and the top layer", () => {
  it("keeps a high z-index inside its context", () => {
    const tree: Box = {
      name: "root",
      children: [
        { name: "low", position: "relative", zIndex: 1, children: [{ name: "high", position: "absolute", zIndex: 99 }] },
        { name: "next", position: "relative", zIndex: 2 },
      ],
    };
    expect(paintOrder(tree)).toEqual(["root", "low", "high", "next"]);
    expect(contextsAround(tree, "high").map((c) => c.name)).toEqual(["root", "low"]);
  });

  it("ignores z-index on a box that is not positioned", () => {
    const tree: Box = { name: "root", children: [{ name: "plain", zIndex: 9 }, { name: "placed", position: "relative" }] };
    expect(isAbove(tree, "placed", "plain")).toBe(true);
    expect(contextReason({ name: "plain", zIndex: 9 })).toBeUndefined();
  });

  it("paints top layer boxes last, in the order they were opened", () => {
    const tree: Box = {
      name: "root",
      children: [
        { name: "second", topLayer: 2 },
        { name: "first", topLayer: 1 },
        { name: "toast", position: "fixed", zIndex: 1000 },
      ],
    };
    expect(paintOrder(tree)).toEqual(["root", "toast", "first", "second"]);
  });

  it("orders nested top layer boxes by when each was opened", () => {
    const tree: Box = {
      name: "root",
      children: [{ name: "outer", topLayer: 2, children: [{ name: "inner", topLayer: 1 }] }],
    };
    expect(paintOrder(tree)).toEqual(["root", "inner", "outer"]);
  });

  it("property: every box is painted once, and a context's boxes stay together", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const tree = randomTree(seed);
      const order = paintOrder(tree);
      expect([...order].sort()).toEqual(names(tree).sort());
      for (const box of all(tree).filter((b) => contextReason(b))) {
        const inside = names(box);
        const at = inside.map((name) => order.indexOf(name)).sort((a, b) => a - b);
        expect(at.at(-1)! - at[0]!, `seed ${seed}, ${box.name}`).toBe(inside.length - 1);
      }
    }
  });
});
