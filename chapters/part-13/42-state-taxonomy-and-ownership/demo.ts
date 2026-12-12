import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { classifyState, OWNER, runDuplicated, runOwned, script, type StateTraits } from "./state-taxonomy-and-ownership.js";

const actions = script(mulberry32(42), 40);
const dup = runDuplicated(actions);
const own = runOwned(actions);
const sameSource = JSON.stringify(dup.final.items) === JSON.stringify(own.final.items);

const pieces: Array<[string, StateTraits]> = [
  ["todo items", { fromServer: true }],
  ["active filter", { shareableInLink: true }],
  ["new-todo text box", { unsavedUserInput: true }],
  ["theme", { usedAcrossRoutes: true }],
  ["hovered row", {}],
  ["open count", { derivable: true }],
  ["visible list", { derivable: true }],
];

section("MODEL: one todo feature, 40 seeded actions, state kept two ways");
section("[1/3] Where each piece of state belongs");
table(
  ["state", "kind", "owner"],
  pieces.map(([name, t]) => [name, classifyState(t), OWNER[classifyState(t)]]),
);
section("[2/3] Copies vs one owner plus selectors");
table(
  ["model", "desyncs", "stale after", "count", "openCount", "visible", "selected"],
  [
    ["duplicated copies", dup.desyncs, `${dup.staleActions}/${dup.actions}`, dup.byField.count, dup.byField.openCount, dup.byField.visible, dup.byField.selected],
    ["single owner + derive", own.desyncs, `${own.staleActions}/${own.actions}`, 0, 0, 0, 0],
  ],
);
section(`  Source of truth identical in both runs: ${sameSource ? "yes" : "no"}; only the copies drift.`);
section("[3/3] What the numbers mean");
section("  A copy is a second owner. Every write must remember it, and the first one that forgets is a bug.");
result([
  `duplicated copies: ${dup.desyncs} desyncs over ${dup.actions} actions; the screen disagrees with the data after ${dup.staleActions}.`,
  `single owner plus derived values: ${own.desyncs} desyncs.`,
]);
