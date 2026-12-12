import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { intersects, type Box } from "./scene-graph-and-canvas-editor.js";

describe("Challenge 1 — quadtree insert and query", () => {
  it("returns exactly the boxes that intersect the query while comparing few of them", async () => {
    // @ts-expect-error challenge
    const { createQuadtree } = await import("./scene-graph-and-canvas-editor.js");
    const rng = mulberry32(11);
    const tree = createQuadtree({ x0: 0, y0: 0, x1: 10_000, y1: 10_000 }, 8);
    const boxes: Box[] = [];
    for (let i = 0; i < 20_000; i++) {
      const [x, y] = [rng.int(0, 9_960), rng.int(0, 9_960)];
      boxes.push({ x0: x, y0: y, x1: x + rng.int(1, 40), y1: y + rng.int(1, 40) });
      tree.insert(i, boxes[i]);
    }
    let compared = 0;
    for (let q = 0; q < 200; q++) {
      const [x, y] = [rng.int(0, 9_800), rng.int(0, 9_800)];
      const query = { x0: x, y0: y, x1: x + 200, y1: y + 200 };
      const want = boxes.flatMap((b, i) => (intersects(b, query) ? [i] : []));
      expect([...tree.query(query)].sort((a: number, b: number) => a - b)).toEqual(want);
      compared += tree.compared();
    }
    expect(compared / 200).toBeLessThan(400);
  });
});

describe("Challenge 2 — snapping guides", () => {
  it("snaps the nearest left, centre or right edge within the threshold and reports the guide", async () => {
    // @ts-expect-error challenge
    const { snap } = await import("./scene-graph-and-canvas-editor.js");
    const moving = { x0: 103, y0: 50, x1: 133, y1: 70 };
    const others = [
      { x0: 100, y0: 0, x1: 120, y1: 20 },
      { x0: 300, y0: 47, x1: 340, y1: 75 },
    ];
    expect(snap(moving, others, 5)).toEqual({ dx: 2, dy: 1, xGuide: 120, yGuide: 61 });
    expect(snap(moving, others, 1)).toEqual({ dx: 0, dy: 1, xGuide: null, yGuide: 61 });
    expect(snap(moving, [], 5)).toEqual({ dx: 0, dy: 0, xGuide: null, yGuide: null });

    const rng = mulberry32(5);
    for (let i = 0; i < 200; i++) {
      const box = (): Box => {
        const [x, y] = [rng.int(0, 500), rng.int(0, 500)];
        return { x0: x, y0: y, x1: x + rng.int(10, 80), y1: y + rng.int(10, 80) };
      };
      const m = box();
      const r = snap(m, [box(), box(), box()], 8);
      if (r.xGuide === null) continue;
      const edges = [m.x0 + r.dx, (m.x0 + m.x1) / 2 + r.dx, m.x1 + r.dx];
      expect(edges).toContain(r.xGuide);
      expect(Math.abs(r.dx)).toBeLessThanOrEqual(8);
    }
  });
});
