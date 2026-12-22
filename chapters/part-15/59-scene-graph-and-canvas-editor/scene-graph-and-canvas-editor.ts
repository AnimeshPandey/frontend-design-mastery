import type { Rng } from "../../../lib/rng.js";

/** 2D affine matrix in canvas/DOMMatrix order: x' = a x + c y + e, y' = b x + d y + f. */
export type Mat = [number, number, number, number, number, number];
export type Box = { x0: number; y0: number; x1: number; y1: number };

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];
export const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];
export const scale = (sx: number, sy = sx): Mat => [sx, 0, 0, sy, 0, 0];
export const rotate = (rad: number): Mat => [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0];

export const multiply = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const compose = (...ms: Mat[]): Mat => ms.reduce(multiply, IDENTITY);
export const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export function invert(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2];
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}

export const intersects = (a: Box, b: Box) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
export const union = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

/** Nodes are added parent first; a node with w = 0 is a group. Later nodes paint on top. */
export function createScene() {
  const parent: number[] = [];
  const local: Mat[] = [];
  const world: Mat[] = [];
  const inverse: Mat[] = [];
  const size: Array<[number, number]> = [];
  const children: number[][] = [];
  const shapes: number[] = [];

  const refresh = (id: number) => {
    world[id] = parent[id]! < 0 ? local[id]! : multiply(world[parent[id]!]!, local[id]!);
    inverse[id] = invert(world[id]!);
    for (const c of children[id]!) refresh(c);
  };

  return {
    shapes,
    add(p: number, m: Mat, w = 0, h = 0): number {
      const id = parent.length;
      parent.push(p);
      local.push(m);
      size.push([w, h]);
      children.push([]);
      if (p >= 0) children[p]!.push(id);
      if (w > 0) shapes.push(id);
      refresh(id);
      return id;
    },
    setLocal(id: number, m: Mat) {
      local[id] = m;
      refresh(id);
    },
    local: (id: number) => local[id]!,
    world: (id: number) => world[id]!,
    bounds(id: number): Box {
      const [w, h] = size[id]!;
      const pts = [apply(world[id]!, 0, 0), apply(world[id]!, w, 0), apply(world[id]!, 0, h), apply(world[id]!, w, h)];
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    },
    contains(id: number, x: number, y: number): boolean {
      const [lx, ly] = apply(inverse[id]!, x, y);
      const [w, h] = size[id]!;
      return lx >= 0 && lx <= w && ly >= 0 && ly <= h;
    },
  };
}
export type Scene = ReturnType<typeof createScene>;

/** Uniform grid: each shape's bounding box is listed in every cell it overlaps. */
export function createGrid(cell: number) {
  const cells = new Map<string, Set<number>>();
  const boxes = new Map<number, Box>();
  const keys = (b: Box) => {
    const out: string[] = [];
    for (let i = Math.floor(b.x0 / cell); i <= Math.floor(b.x1 / cell); i++)
      for (let j = Math.floor(b.y0 / cell); j <= Math.floor(b.y1 / cell); j++) out.push(`${i},${j}`);
    return out;
  };
  const grid = {
    insert(id: number, b: Box) {
      boxes.set(id, b);
      for (const k of keys(b)) (cells.get(k) ?? cells.set(k, new Set()).get(k)!).add(id);
    },
    remove(id: number) {
      const b = boxes.get(id);
      if (!b) return;
      for (const k of keys(b)) cells.get(k)?.delete(id);
      boxes.delete(id);
    },
    atPoint: (x: number, y: number): number[] => [...(cells.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) ?? [])],
    inBox(b: Box): number[] {
      const found = new Set<number>();
      for (const k of keys(b)) for (const id of cells.get(k) ?? []) if (intersects(boxes.get(id)!, b)) found.add(id);
      return [...found];
    },
  };
  return grid;
}
export type Grid = ReturnType<typeof createGrid>;

/** Topmost shape under the point, scanning every shape from the top. */
export function hitLinear(scene: Scene, x: number, y: number) {
  let checks = 0;
  for (let i = scene.shapes.length - 1; i >= 0; i--) {
    checks++;
    if (scene.contains(scene.shapes[i]!, x, y)) return { id: scene.shapes[i]!, checks };
  }
  return { id: -1, checks };
}

export function hitIndexed(scene: Scene, grid: Grid, x: number, y: number) {
  let checks = 0;
  for (const id of grid.atPoint(x, y).sort((a, b) => b - a)) {
    checks++;
    if (scene.contains(id, x, y)) return { id, checks };
  }
  return { id: -1, checks };
}

/** Moves a shape and returns the shapes a dirty-rect redraw must repaint. */
export function moveShape(scene: Scene, grid: Grid, id: number, dx: number, dy: number): number[] {
  const before = scene.bounds(id);
  scene.setLocal(id, multiply(translate(dx, dy), scene.local(id)));
  const after = scene.bounds(id);
  grid.remove(id);
  grid.insert(id, after);
  return grid.inBox(union(before, after));
}

/** 100 boards × 10 rotated, scaled groups × 100 rectangles. */
export function buildScene(rng: Rng, boards = 100, groups = 10, perGroup = 100) {
  const scene = createScene();
  for (let b = 0; b < boards; b++) {
    const board = scene.add(-1, translate(rng.int(0, 18_000), rng.int(0, 18_000)));
    for (let g = 0; g < groups; g++) {
      const m = compose(translate(rng.int(0, 1_500), rng.int(0, 1_500)), rotate(rng.next() * Math.PI * 2), scale(0.5 + rng.next() * 1.5));
      const group = scene.add(board, m);
      for (let s = 0; s < perGroup; s++) scene.add(group, translate(rng.int(0, 150), rng.int(0, 150)), rng.int(4, 20), rng.int(4, 20));
    }
  }
  return scene;
}

export function indexScene(scene: Scene, cell = 100): Grid {
  const grid = createGrid(cell);
  for (const id of scene.shapes) grid.insert(id, scene.bounds(id));
  return grid;
}

type QuadNode = { box: Box; items: Array<[number, Box]>; kids: QuadNode[] | null };

export function createQuadtree(bounds: Box, capacity = 8, maxDepth = 10) {
  const root: QuadNode = { box: bounds, items: [], kids: null };
  let compared = 0;
  const fits = (inner: Box, outer: Box) => inner.x0 >= outer.x0 && inner.x1 <= outer.x1 && inner.y0 >= outer.y0 && inner.y1 <= outer.y1;
  const split = (n: QuadNode) => {
    const { x0, y0, x1, y1 } = n.box;
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    n.kids = [
      { box: { x0, y0, x1: mx, y1: my }, items: [], kids: null },
      { box: { x0: mx, y0, x1, y1: my }, items: [], kids: null },
      { box: { x0, y0: my, x1: mx, y1 }, items: [], kids: null },
      { box: { x0: mx, y0: my, x1, y1 }, items: [], kids: null },
    ];
    const keep: Array<[number, Box]> = [];
    for (const it of n.items) {
      const kid = n.kids.find((k) => fits(it[1], k.box));
      if (kid) kid.items.push(it);
      else keep.push(it);
    }
    n.items = keep;
  };
  const insert = (n: QuadNode, it: [number, Box], depth: number): void => {
    if (n.kids) {
      const kid = n.kids.find((k) => fits(it[1], k.box));
      if (kid) return insert(kid, it, depth + 1);
    }
    n.items.push(it);
    if (!n.kids && n.items.length > capacity && depth < maxDepth) split(n);
  };
  return {
    insert: (id: number, box: Box) => insert(root, [id, box], 0),
    query(box: Box): number[] {
      compared = 0;
      const out: number[] = [];
      const walk = (n: QuadNode) => {
        for (const [id, b] of n.items) {
          compared++;
          if (intersects(b, box)) out.push(id);
        }
        for (const k of n.kids ?? []) if (intersects(k.box, box)) walk(k);
      };
      walk(root);
      return out;
    },
    compared: () => compared,
  };
}

export function snap(moving: Box, others: Box[], threshold: number) {
  const pick = (mine: number[], theirs: number[][]) => {
    let best: { d: number; at: number } | null = null;
    for (const t of theirs) for (const a of mine) for (const b of t) if (Math.abs(b - a) <= threshold && (!best || Math.abs(b - a) < Math.abs(best.d))) best = { d: b - a, at: b };
    return best;
  };
  const xs = (b: Box) => [b.x0, (b.x0 + b.x1) / 2, b.x1];
  const ys = (b: Box) => [b.y0, (b.y0 + b.y1) / 2, b.y1];
  const x = pick(xs(moving), others.map(xs));
  const y = pick(ys(moving), others.map(ys));
  return { dx: x?.d ?? 0, dy: y?.d ?? 0, xGuide: x?.at ?? null, yGuide: y?.at ?? null };
}


export const DRAG_REDRAWS = [
  { how: "full canvas", kind: "full" },
  { how: "one dirty rectangle around the selection", kind: "one" },
  { how: "a dirty rectangle per moved shape", kind: "each" },
  { how: "selection lifted onto an overlay canvas", kind: "overlay" },
] as const;
export type DragRedraw = (typeof DRAG_REDRAWS)[number];

/** Drags the selection by (dx, dy) in world space each frame; returns shapes repainted per frame. */
export function dragSelection(scene: Scene, grid: Grid, selection: number[], frames: number, dx: number, dy: number) {
  const boxes = () => selection.map((id) => scene.bounds(id));
  const under = (dirty: Box[]) => new Set(dirty.flatMap((b) => grid.inBox(b))).size;
  // The overlay repaints the base under the selection once at pick-up and once at drop.
  const total: Record<DragRedraw["kind"], number> = { full: 0, one: 0, each: 0, overlay: under(boxes()) };
  for (let f = 0; f < frames; f++) {
    const dirty = selection.map((id) => {
      const before = scene.bounds(id);
      const w = scene.world(id);
      scene.setLocal(id, compose(scene.local(id), invert(w), translate(dx, dy), w));
      grid.remove(id);
      grid.insert(id, scene.bounds(id));
      return union(before, scene.bounds(id));
    });
    total.full += scene.shapes.length;
    total.one += grid.inBox(dirty.reduce(union)).length;
    total.each += under(dirty);
    total.overlay += selection.length;
  }
  total.overlay += under(boxes());
  const perFrame = (k: DragRedraw["kind"]) => Math.round((total[k] / frames) * 10) / 10;
  return { full: perFrame("full"), one: perFrame("one"), each: perFrame("each"), overlay: perFrame("overlay") };
}
