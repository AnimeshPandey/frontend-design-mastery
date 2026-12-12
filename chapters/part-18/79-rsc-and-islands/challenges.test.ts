import { describe, expect, it } from "vitest";

type Node = { id: string; codeKB: number; interactive: boolean; slot?: boolean; children: Node[] };
const n = (id: string, codeKB: number, interactive: boolean, children: Node[] = [], slot = false): Node => ({ id, codeKB, interactive, slot, children });

describe("Challenge 1 — client boundary placement", () => {
  it("puts a boundary on each topmost interactive node and keeps slotted server content off the client", async () => {
    // @ts-expect-error challenge
    const { placeBoundaries } = await import("./rsc-and-islands.js");
    const tree = n("root", 5, false, [
      n("header", 8, false, [n("search", 14, true)]),
      n("tabs", 10, true, [n("tab list", 4, false), n("panel", 30, false, [n("chart", 25, true)], true)]),
      n("article", 12, false),
    ]);
    expect(placeBoundaries(tree)).toEqual({ boundaries: ["search", "tabs", "chart"], clientKB: 53 });
    expect(placeBoundaries(n("static", 9, false, [n("text", 3, false)]))).toEqual({ boundaries: [], clientKB: 0 });
    expect(placeBoundaries(n("app", 20, true, [n("child", 5, true)]))).toEqual({ boundaries: ["app"], clientKB: 25 });
  });
});

describe("Challenge 2 — streamed chunk order", () => {
  it("flushes each Suspense boundary when its data and its parent are ready", async () => {
    // @ts-expect-error challenge
    const { streamOrder } = await import("./rsc-and-islands.js");
    const order = streamOrder(40, [
      { id: "reviews", parent: null, readyMs: 900 },
      { id: "review summary", parent: "reviews", readyMs: 300 },
      { id: "details", parent: null, readyMs: 120 },
      { id: "price", parent: "details", readyMs: 50 },
      { id: "recommendations", parent: null, readyMs: 600 },
      { id: "banner", parent: null, readyMs: 10 },
    ]);
    expect(order).toEqual([
      { id: "shell", at: 40 },
      { id: "banner", at: 40 },
      { id: "details", at: 120 },
      { id: "price", at: 120 },
      { id: "recommendations", at: 600 },
      { id: "reviews", at: 900 },
      { id: "review summary", at: 900 },
    ]);
  });
});
