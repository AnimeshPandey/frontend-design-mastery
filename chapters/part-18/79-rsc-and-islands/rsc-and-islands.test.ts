import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { PAGE, cost, findUnserializable, randomPage, streaming } from "./rsc-and-islands.js";

describe("rendering strategies", () => {
  it("hydrates every node with full hydration and only interactive subtrees otherwise", () => {
    expect(cost(PAGE, "full hydration").hydrated).toBe(1_220);
    expect(cost(PAGE, "islands").hydrated).toBe(160);
    expect(cost(PAGE, "server components").hydrated).toBe(160);
  });

  it("property: islands never ship or hydrate more than full hydration", () => {
    for (let seed = 0; seed < 200; seed++) {
      const page = randomPage(mulberry32(seed));
      const full = cost(page, "full hydration");
      const islands = cost(page, "islands");
      const rsc = cost(page, "server components");
      if (islands.js > full.js || islands.hydrated > full.hydrated || rsc.hydrated !== islands.hydrated) throw new Error(`seed ${seed}`);
    }
  });
});

describe("boundary props", () => {
  it("flags functions, symbols and class instances anywhere in the props", () => {
    expect(findUnserializable({ a: [1, { b: () => 1 }], c: Symbol("x") })).toEqual(["props.a[1].b: function", "props.c: symbol"]);
    expect(findUnserializable({ d: new Date(0), m: new Map([["k", 1]]), s: new Set([1]), n: null, u: undefined, g: Symbol.for("x") })).toEqual([]);
    expect(findUnserializable({ e: new Error("x") })).toEqual(["props.e: Error instance"]);
    expect(findUnserializable(Object.create(null))).toEqual(["props: null-prototype object"]);
  });
});

describe("streaming", () => {
  it("shows each part when its own data is ready instead of when the slowest is", () => {
    const parts = [{ name: "a", dataMs: 10 }, { name: "b", dataMs: 300 }];
    expect(streaming(50, parts, true).map((p) => p.at)).toEqual([50, 50, 300]);
    expect(streaming(50, parts, false).map((p) => p.at)).toEqual([300, 300, 300]);
  });
});
