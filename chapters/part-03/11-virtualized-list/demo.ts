import { result, section, table } from "../../../lib/demo-format.js";
import { OVERSCANS, fling, virtualize } from "./virtualized-list.js";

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
section("[3/3] A fling at 9,600 px/s slowing by 5% a frame: rows mounted against blank rows");
const fl = OVERSCANS.map((o) => ({ how: o.how, ...fling(o, 160, 0.95, rowHeight, viewportHeight) }));
table(
  ["overscan", "rows mounted", "frames with blank rows", "worst blank rows in a frame"],
  fl.map((r) => [r.how, String(r.rows), `${r.blankFrames} of ${r.frames}`, String(r.worstBlank)]),
);
result([
  `naive ${naiveNodes} nodes; virtualized ${mid.visibleCount} nodes at mid-list (overscan ${overscan}).`,
  "50,000 rows stay scrollable without mounting 50,000 DOM nodes.",
  `in a fling, overscan 0 showed blank rows in ${fl[0]!.blankFrames} of ${fl[0]!.frames} frames; overscan 3 in ${fl[1]!.blankFrames} with up to ${fl[1]!.worstBlank} rows; overscan 10 in ${fl[2]!.blankFrames} with ${fl[2]!.rows} rows mounted; 10 ahead and 1 behind also ${fl[3]!.blankFrames} with ${fl[3]!.rows}.`,
]);
