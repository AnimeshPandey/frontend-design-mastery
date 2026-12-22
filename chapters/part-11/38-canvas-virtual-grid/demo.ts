import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DPR, SCROLL_PAINTS, VIEW, flings, hitTest, scrollRun, windowGrid } from "./canvas-virtual-grid.js";

const input = {
  rows: 1000,
  cols: 100,
  cellW: 80,
  cellH: 24,
  viewportW: 800,
  viewportH: 600,
  scrollX: 400,
  scrollY: 2400,
  overscan: 1,
};

const w = windowGrid(input);
const hit = hitTest(input, 40, 30);

section("SIMULATION: 100k cells — DOM node cap vs windowed canvas draws");
section("[1/3] Window");
table(
  ["strategy", "nodes_or_draws"],
  [
    ["DOM all cells", w.domNodesIfMounted],
    ["canvas window drawCalls", w.drawCalls],
  ],
);
section("[2/3] Hit-test");
section(`  click (40,30) → id=${hit?.id} row=${hit?.row} col=${hit?.col}`);
section(`  window rows [${w.rowStart},${w.rowEnd}) cols [${w.colStart},${w.colEnd})`);
const scroll = flings(mulberry32(38), 3600);
section(`[3/3] One minute of flings at 60 fps over ${VIEW.rows} rows: draws per scrolling frame and memory at DPR ${DPR}`);
const paints = SCROLL_PAINTS.map((p) => ({ how: p.how, ...scrollRun(scroll, p) }));
table(
  ["on scroll", "mean draws", "p95 draws", "worst frame", "canvas or tile memory MiB"],
  paints.map((r) => [r.how, String(r.meanDraws), String(r.p95Draws), String(r.maxDraws), String(r.memMB)]),
);
result([
  `DOM ${w.domNodesIfMounted} vs canvas draws ${w.drawCalls}; hit ${hit?.id}.`,
  "100k cells stay interactive without 100k DOM nodes.",
  `${paints[0]!.frames} scrolling frames: full redraw ${paints[0]!.meanDraws} mean, ${paints[0]!.maxDraws} worst; copy and strip ${paints[1]!.meanDraws} mean, ${paints[1]!.maxDraws} worst; tiles ${paints[2]!.meanDraws} mean but ${paints[2]!.maxDraws} worst and ${paints[2]!.memMB} MiB against ${paints[1]!.memMB}.`,
]);
