import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  apply,
  buildScene,
  compose,
  createScene,
  dragSelection,
  hitIndexed,
  hitLinear,
  IDENTITY,
  indexScene,
  invert,
  moveShape,
  rotate,
  scale,
  translate,
  type Mat,
} from "./scene-graph-and-canvas-editor.js";

const close = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

describe("transforms", () => {
  it("translate after rotate moves the rotated point", () => {
    const [x, y] = apply(compose(translate(10, 0), rotate(Math.PI / 2)), 1, 0);
    expect([Math.round(x), Math.round(y)]).toEqual([10, 1]);
  });

  it("property: a composed matrix equals applying each nested transform in turn, and inverts back", () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 500; i++) {
      const ms: Mat[] = Array.from({ length: 3 }, () => compose(translate(rng.int(-500, 500), rng.int(-500, 500)), rotate(rng.next() * 6.3), scale(0.25 + rng.next() * 3)));
      const [px, py] = [rng.int(-100, 100), rng.int(-100, 100)];
      const [ax, ay] = apply(compose(...ms), px, py);
      const [bx, by] = ms.reduceRight<[number, number]>((p, m) => apply(m, p[0], p[1]), [px, py]);
      const [cx, cy] = apply(invert(compose(...ms)), ax, ay);
      if (!close(ax, bx) || !close(ay, by) || !close(cx, px) || !close(cy, py)) throw new Error(`chain ${i} does not compose`);
    }
  });
});

describe("scene", () => {
  it("a child inherits its parent's transform and later shapes are on top", () => {
    const s = createScene();
    const g = s.add(-1, compose(translate(100, 100), scale(2)));
    const a = s.add(g, IDENTITY, 10, 10);
    const b = s.add(g, translate(5, 5), 10, 10);
    expect(s.bounds(a)).toEqual({ x0: 100, y0: 100, x1: 120, y1: 120 });
    expect(hitLinear(s, 115, 115).id).toBe(b);
    expect(hitLinear(s, 105, 105).id).toBe(a);
    expect(hitLinear(s, 99, 99).id).toBe(-1);
  });

  it("moving a group's child updates its bounds and the index", () => {
    const s = createScene();
    const g = s.add(-1, translate(0, 0));
    const a = s.add(g, translate(0, 0), 10, 10);
    const grid = indexScene(s, 50);
    expect(moveShape(s, grid, a, 200, 0)).toEqual([a]);
    expect(hitIndexed(s, grid, 205, 5).id).toBe(a);
    expect(hitIndexed(s, grid, 5, 5).id).toBe(-1);
  });

  it("property: the grid finds the same topmost shape as the linear scan", () => {
    const rng = mulberry32(3);
    const scene = buildScene(rng, 10, 5, 40);
    const grid = indexScene(scene);
    for (let q = 0; q < 300; q++) {
      const b = scene.bounds(scene.shapes[rng.int(0, scene.shapes.length - 1)]!);
      const [x, y] = [b.x0 + rng.next() * (b.x1 - b.x0), b.y0 + rng.next() * (b.y1 - b.y0)];
      if (hitLinear(scene, x, y).id !== hitIndexed(scene, grid, x, y).id) throw new Error(`query ${q} disagrees`);
    }
  });
});

describe("dragSelection", () => {
  it("repaints the whole canvas, one box around the selection, a box per shape, or the selection on an overlay", () => {
    const s = createScene();
    const a = s.add(-1, IDENTITY, 10, 10);
    s.add(-1, translate(5, 5), 10, 10);
    s.add(-1, translate(100, 0), 10, 10);
    const d = s.add(-1, translate(200, 0), 10, 10);
    s.add(-1, translate(300, 300), 10, 10);
    const grid = indexScene(s, 50);
    expect(dragSelection(s, grid, [a, d], 2, 10, 0)).toEqual({ full: 5, one: 4, each: 3, overlay: 4.5 });
    expect([s.bounds(a), s.bounds(d)]).toEqual([
      { x0: 20, y0: 0, x1: 30, y1: 10 },
      { x0: 220, y0: 0, x1: 230, y1: 10 },
    ]);
  });
});
