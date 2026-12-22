import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { buildScene, DRAG_REDRAWS, dragSelection, hitIndexed, hitLinear, indexScene, moveShape } from "./scene-graph-and-canvas-editor.js";

const QUERIES = 500;
const MOVES = 100;
const SELECTED = 20;
const FRAMES = 60;
const rng = mulberry32(59);
const scene = buildScene(rng);
const grid = indexScene(scene);
const n = scene.shapes.length;

let linearChecks = 0;
let gridChecks = 0;
let agree = 0;
let hits = 0;
for (let q = 0; q < QUERIES; q++) {
  let x: number;
  let y: number;
  if (q % 2 === 0) {
    const b = scene.bounds(scene.shapes[rng.int(0, n - 1)]!);
    [x, y] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  } else [x, y] = [rng.next() * 20_000, rng.next() * 20_000];
  const a = hitLinear(scene, x, y);
  const b = hitIndexed(scene, grid, x, y);
  linearChecks += a.checks;
  gridChecks += b.checks;
  if (a.id === b.id) agree++;
  if (a.id >= 0) hits++;
}

let repainted = 0;
let most = 0;
for (let m = 0; m < MOVES; m++) {
  const dirty = moveShape(scene, grid, scene.shapes[rng.int(0, n - 1)]!, rng.int(-30, 30), rng.int(-30, 30));
  repainted += dirty.length;
  most = Math.max(most, dirty.length);
}

const group = rng.int(0, n / 100 - 1);
const grouped = scene.shapes.slice(group * 100, group * 100 + SELECTED);
const spread = new Set<number>();
while (spread.size < SELECTED) spread.add(scene.shapes[rng.int(0, n - 1)]!);
const inGroup = dragSelection(scene, grid, grouped, FRAMES, 5, 3);
const across = dragSelection(scene, grid, [...spread], FRAMES, 5, 3);
const fmt = (x: number) => x.toLocaleString("en-US");

section(`MODEL: ${n.toLocaleString("en-US")} rectangles in 100 boards × 10 rotated, scaled groups; 3 levels of nested transforms`);
section(`[1/3] ${QUERIES} hit tests (half on a shape's centre, half anywhere): ${hits} hit a shape`);
table(
  ["hit test", "shapes checked per query", "same answer as linear"],
  [
    ["linear scan from the top", (linearChecks / QUERIES).toFixed(0), "-"],
    ["grid index, 100 × 100 cells", (gridChecks / QUERIES).toFixed(2), `${agree} of ${QUERIES}`],
  ],
);
section(`[2/3] ${MOVES} single-shape moves, repainting only the dirty rectangle`);
table(
  ["redraw", "shapes repainted per move"],
  [
    ["full canvas", n.toLocaleString("en-US")],
    ["dirty rectangle (old ∪ new bounds)", `${(repainted / MOVES).toFixed(2)} on average, ${most} at most`],
  ],
);
section(`[3/3] Dragging ${SELECTED} selected shapes 5 px right and 3 px down per frame for ${FRAMES} frames: shapes repainted per frame`);
table(
  ["redraw while dragging", `${SELECTED} shapes from one group`, `${SELECTED} shapes from across the canvas`],
  DRAG_REDRAWS.map((d) => [d.how, fmt(inGroup[d.kind]), fmt(across[d.kind])]),
);
result([
  `hit testing: the linear scan checks ${(linearChecks / QUERIES).toFixed(0)} shapes per query, the grid ${(gridChecks / QUERIES).toFixed(2)}, same answer in ${agree} of ${QUERIES}.`,
  `moving one shape repaints ${(repainted / MOVES).toFixed(2)} shapes on average instead of ${n.toLocaleString("en-US")}.`,
  `dragging ${SELECTED} shapes: one rectangle around them repaints ${fmt(inGroup.one)} per frame from one group but ${fmt(across.one)} from across the canvas; a rectangle per shape ${fmt(inGroup.each)} and ${fmt(across.each)}; an overlay ${fmt(inGroup.overlay)} and ${fmt(across.overlay)}.`,
]);
