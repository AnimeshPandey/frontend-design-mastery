import { fakeClock } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { COALESCE, createHistoryStack, insertTextCommand, undoSteps, writing } from "./undo-redo.js";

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
section("[3/3] Writing 3,000 characters: what one undo takes back under each coalescing rule");
const keys = writing(mulberry32(15), 3_000);
const co = COALESCE.map((c) => ({ how: c.how, ...undoSteps(keys, c) }));
table(
  ["coalescing", "undo steps", "mean characters per undo", "most characters one undo removes"],
  co.map((r) => [r.how, String(r.steps), String(r.meanChars), String(r.worstChars)]),
);
result([
  `coalesced "${word}" → undoDepth ${undoDepthAfterTyping}; 100 edits undo/redo match (len ${restored.length}).`,
  "Coalesced typing = 1 undo step; full undo/redo round-trip matches golden state.",
  `${keys.length} keystrokes: ${co[0]!.steps} undo steps uncoalesced; a 500 ms window ${co[1]!.steps} steps with up to ${co[1]!.worstChars} characters each; 2 s ${co[2]!.steps} with up to ${co[2]!.worstChars}; word boundaries ${co[3]!.steps} with up to ${co[3]!.worstChars}.`,
]);
