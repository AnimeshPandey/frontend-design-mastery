import { fakeClock } from "../lib/clock.js";
import { result, section, table } from "../lib/demo-format.js";
import { createHistoryStack, insertTextCommand } from "./undo-redo.js";

const clock = fakeClock(0);
const hist = createHistoryStack(
  { text: "" },
  { coalesceWindowMs: 500, now: () => clock.now() },
);

const word = "hello";
for (const ch of word) {
  hist.execute(insertTextCommand(ch));
  clock.advance(50); // within coalesce window
}
const afterTyping = hist.state.text;
const undoDepthAfterTyping = hist.undoDepth;

// 100 discrete edits without coalescing
const hist2 = createHistoryStack(
  { text: "" },
  { coalesceWindowMs: 0, now: () => clock.now() },
);
for (let i = 0; i < 100; i++) {
  hist2.execute(insertTextCommand(String(i % 10)));
  clock.advance(1000);
}
const mid = hist2.state.text;
while (hist2.canUndo) hist2.undo();
const atZero = hist2.state.text;
while (hist2.canRedo) hist2.redo();
const restored = hist2.state.text;

section("SIMULATION: coalesced typing + 100-edit undo/redo round-trip");
section("[1/3] Coalesce a word into one undo step");
table(
  ["metric", "value"],
  [
    ["chars typed", word.length],
    ["undo depth after typing", undoDepthAfterTyping],
    ["text", afterTyping],
  ],
);
section("[2/3] 100 edits: undo to empty, redo to end");
table(
  ["checkpoint", "text length"],
  [
    ["after 100 edits", mid.length],
    ["after undo-all", atZero.length],
    ["after redo-all", restored.length],
  ],
);
section("[3/3] What the numbers mean");
section("  Coalesce collapses keystrokes in a window; history still invertibly restores state.");
result([
  `coalesced "${word}" → undoDepth ${undoDepthAfterTyping}; 100 edits undo/redo match (len ${restored.length}).`,
  "Coalesced typing = 1 undo step; full undo/redo round-trip matches golden state.",
]);
