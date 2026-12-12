import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { EVENTS, explore, fetchMachine, script } from "./state-machines-and-statecharts.js";

const STEPS = 10_000;
const { flags, machine } = explore(script(mulberry32(42), STEPS));
const states = fetchMachine.reachable(EVENTS);

section(`MODEL: a fetch button, ${STEPS.toLocaleString("en-US")} seeded events with double clicks, cancels and late responses`);
section("[1/3] State space");
table(
  ["model", "representable", "valid"],
  [
    ["3 boolean flags", "2^3 = 8 combinations", 4],
    ["finite state machine", `${states.length} states: ${states.join(", ")}`, states.length],
  ],
);
section("[2/3] What the run reached");
table(
  ["model", "impossible combos", "steps in one", "late events applied"],
  [
    ["boolean flags", flags.impossibleCombos.length, flags.impossibleSteps, flags.lateApplied],
    ["state machine", machine.impossibleCombos.length, machine.impossibleSteps, machine.lateApplied],
  ],
);
section(`  Flags reached: ${flags.impossibleCombos.join(", ")}.`);
section(`  The machine ignored ${machine.ignored} events its current state does not handle.`);
section("[3/3] What the numbers mean");
section("  Flags make every combination representable; a machine makes only the valid ones representable.");
result([
  `boolean flags: ${flags.impossibleCombos.length} impossible combinations, ${flags.impossibleSteps} of ${STEPS} steps in one.`,
  `state machine: ${machine.impossibleCombos.length} impossible combinations; ${machine.ignored} events ignored by the current state.`,
]);
