import { result, section, table } from "../lib/demo-format.js";
import { virtualize } from "./virtualized-list.js";

const rowCount = 50_000;
const rowHeight = 36;
const viewportHeight = 600;
const overscan = 3;

const naiveNodes = rowCount;
const mid = virtualize({
  rowCount,
  rowHeight,
  viewportHeight,
  overscan,
  scrollTop: 20_000,
});
const top = virtualize({
  rowCount,
  rowHeight,
  viewportHeight,
  overscan,
  scrollTop: 0,
});

section("SIMULATION: 50,000 rows, 36 px each, 600 px viewport, overscan 3");
section("[1/3] DOM nodes if you mount every row vs a window");
table(
  ["strategy", "scrollTop", "nodes"],
  [
    ["naive (all rows)", 0, naiveNodes],
    ["virtualized", 0, top.visibleCount],
    ["virtualized", 20000, mid.visibleCount],
  ],
);
section("[2/3] Window math");
section(
  `  At scrollTop=${mid.offsetY === mid.start * rowHeight ? 20000 : 20000}: start=${mid.start} end=${mid.end} offsetY=${mid.offsetY}`,
);
section(`  totalHeight=${mid.totalHeight} (spacer keeps the scrollbar honest)`);
section("[3/3] What the numbers mean");
section("  Virtualization keeps DOM size near viewport size, not dataset size.");
result([
  `naive ${naiveNodes} nodes; virtualized ${mid.visibleCount} nodes at mid-list (overscan ${overscan}).`,
  "50,000 rows stay scrollable without mounting 50,000 DOM nodes.",
]);
