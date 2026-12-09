import { result, section, table } from "../lib/demo-format.js";
import { hitTest, windowGrid } from "./canvas-virtual-grid.js";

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
section("[3/3] What the numbers mean");
section("  Canvas draws the viewport window; hit-test maps pixels back to cell ids.");
result([
  `DOM ${w.domNodesIfMounted} vs canvas draws ${w.drawCalls}; hit ${hit?.id}.`,
  "100k cells stay interactive without 100k DOM nodes.",
]);
