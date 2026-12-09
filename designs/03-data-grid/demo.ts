import { createDataGridApp } from "./data-grid-app.js";

function main() {
  console.log("SIMULATION: Design 03 data grid (11+15+04+14)");
  const grid = createDataGridApp({
    rowCount: 10_000,
    colCount: 8,
    rowHeight: 28,
    viewportHeight: 560,
    overscan: 4,
  });

  const mid = grid.window(5000);
  console.log(`[A] mid scroll start=${mid.start} end=${mid.end} nodes=${mid.nodeCount}`);

  grid.edit(10, 2, "hello");
  console.log(`[B] edit → ${grid.get(10, 2)}`);
  grid.undo();
  console.log(`    undo → "${grid.get(10, 2)}"`);
  grid.redo();
  console.log(`    redo → ${grid.get(10, 2)}`);

  const interleaved = grid.redrawInterleaved(200);
  const batched = grid.redrawBatched(200);
  console.log(`[C] layout interleaved=${interleaved} batched=${batched}`);

  grid.moveFocus(1);
  grid.moveFocus(1);
  console.log(`[D] focusIndex=${grid.focusIndex}`);

  console.log(
    `\nRESULT: mid nodes=${mid.nodeCount}; undo restores empty; batched layouts=${batched} vs interleaved=${interleaved}; focus=${grid.focusIndex}.`,
  );
}

main();
