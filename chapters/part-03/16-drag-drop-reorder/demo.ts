import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import {
  ORDERINGS,
  createReorderController,
  isPermutation,
  localMoves,
  orderingCost,
  type Move,
} from "./drag-drop-reorder.js";

const initial = ["a", "b", "c", "d", "e", "f", "g", "h"];
const ctrl = createReorderController(initial);

// Drag index 3 ("d") to index 7 (end) — "move 3→7" in 0-based terms for demo clarity.
ctrl.beginDrag(initial[3]!);
ctrl.hoverAt(7);
ctrl.drop();
const afterDrag = [...ctrl.ids];

// Drop outside / cancel leaves order unchanged
const beforeCancel = [...ctrl.ids];
ctrl.beginDrag("b");
ctrl.hoverAt(0);
ctrl.cancel();
const afterCancel = [...ctrl.ids];

// Keyboard Alt+Arrow equivalent
ctrl.moveWithKeyboard("a", 1);
const afterKeyboard = [...ctrl.ids];

section("SIMULATION: reorderable list of 8 ids (pointer + keyboard)");
section("[1/3] Drag item at index 3 to index 7");
table(
  ["stage", "order", "permutation?"],
  [
    ["initial", initial.join(""), "yes"],
    ["after drag 3→7", afterDrag.join(""), String(isPermutation(initial, afterDrag))],
    ["after cancel", afterCancel.join(""), String(afterCancel.join("") === beforeCancel.join(""))],
    ["after keyboard move a→+1", afterKeyboard.join(""), String(isPermutation(initial, afterKeyboard))],
  ],
);
section("[2/3] What changed");
section("  Pointer drop rewrote order; cancel restored the pre-drag sequence.");
section("  Keyboard move produced the same class of permutation (no loss/dup).");
section("[3/3] Saving the order of 500 rows: 1,000 nearby moves, then 1,000 drops into the same slot");
const nearby = localMoves(mulberry32(16), 500, 1_000);
const sameSlot = Array.from({ length: 1_000 }, (): Move => [499, 1]);
const saves = ORDERINGS.map((o) => {
  const a = orderingCost(500, nearby, o);
  const b = orderingCost(500, sameSlot, o);
  const key = o.kind === "whole" ? "none" : o.kind === "float" ? "8-byte float" : `${b.longest} digits`;
  return { how: o.how, rows: a.rows, lost: a.lost, slotRows: b.rows, key };
});
table(
  ["how the order is saved", "rows written, nearby moves", "concurrent pairs with a lost move (of 500)", "rows written, same slot", "longest key"],
  saves.map((r) => [r.how, String(r.rows), String(r.lost), String(r.slotRows), r.key]),
);
result([
  `drag 3→7: ${initial.join("")} → ${afterDrag.join("")}; cancel noop; keyboard still a permutation.`,
  "Drag/keyboard reorder preserves the id set; drop outside cancels.",
  `saving 1,000 moves of 500 rows: the whole order ${saves[0]!.rows} rows and ${saves[0]!.lost} of 500 concurrent pairs lost a move; renumbering ${saves[1]!.rows} rows and ${saves[1]!.lost} pairs scrambled; a fractional index ${saves[2]!.rows} rows and none lost; 1,000 drops into one slot cost the float ${saves[2]!.slotRows} rows and grew string keys to ${saves[3]!.key}.`,
]);
