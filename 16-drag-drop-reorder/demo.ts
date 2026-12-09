import { result, section, table } from "../lib/demo-format.js";
import {
  createReorderController,
  isPermutation,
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
section("[3/3] What the numbers mean");
section("  Reorder must be a permutation of ids — never invent or drop an id.");
result([
  `drag 3→7: ${initial.join("")} → ${afterDrag.join("")}; cancel noop; keyboard still a permutation.`,
  "Drag/keyboard reorder preserves the id set; drop outside cancels.",
]);
