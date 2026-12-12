import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { buildScene, hitIndexed, hitLinear, indexScene, moveShape } from "./scene-graph-and-canvas-editor.js";

const QUERIES = 500;
const MOVES = 100;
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

section(`MODEL: ${n.toLocaleString("en-US")} rectangles in 100 boards × 10 rotated, scaled groups; 3 levels of nested transforms`);
section(`[1/2] ${QUERIES} hit tests (half on a shape's centre, half anywhere): ${hits} hit a shape`);
table(
  ["hit test", "shapes checked per query", "same answer as linear"],
  [
    ["linear scan from the top", (linearChecks / QUERIES).toFixed(0), "-"],
    ["grid index, 100 × 100 cells", (gridChecks / QUERIES).toFixed(2), `${agree} of ${QUERIES}`],
  ],
);
section(`[2/2] ${MOVES} single-shape moves, repainting only the dirty rectangle`);
table(
  ["redraw", "shapes repainted per move"],
  [
    ["full canvas", n.toLocaleString("en-US")],
    ["dirty rectangle (old ∪ new bounds)", `${(repainted / MOVES).toFixed(2)} on average, ${most} at most`],
  ],
);
result([
  `hit testing: the linear scan checks ${(linearChecks / QUERIES).toFixed(0)} shapes per query, the grid ${(gridChecks / QUERIES).toFixed(2)}, same answer in ${agree} of ${QUERIES}.`,
  `moving one shape repaints ${(repainted / MOVES).toFixed(2)} shapes on average instead of ${n.toLocaleString("en-US")}.`,
]);
