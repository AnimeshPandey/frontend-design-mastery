import { result, section, table } from "../lib/demo-format.js";
import { createFocusTrap, createLiveRegion } from "./accessible-patterns.js";

const trap = createFocusTrap();
const live = createLiveRegion("polite");

trap.open(["cancel", "confirm", "close-x"], "open-modal-btn");
const sequence: string[] = [trap.focusId!];
trap.tab();
sequence.push(trap.focusId!);
trap.tab();
sequence.push(trap.focusId!);
trap.tab(); // wrap to first
sequence.push(trap.focusId!);
trap.tab(true); // shift-tab back
sequence.push(trap.focusId!);

live.announce("Dialog opened");
live.announce("Settings saved");

const restored = trap.close();

section("SIMULATION: modal focus trap + polite live region");
section("[1/3] Tab cycles inside the dialog");
table(
  ["step", "focusId"],
  sequence.map((id, i) => [i, id]),
);
section("[2/3] Close restores opener; live region log");
table(
  ["metric", "value"],
  [
    ["restored focus", restored ?? ""],
    ["trap active after close", String(trap.active)],
    ["announcements", live.log.length],
    ["last announcement", live.log[live.log.length - 1] ?? ""],
  ],
);
section("[3/3] What the numbers mean");
section("  Focus never leaves the trap while open; close returns to the opener control.");
result([
  `cycle ${sequence.join("→")}; restored=${restored}; announcements=${live.log.length}.`,
  "Open modal → Tab cycles inside; close → focus restored; polite live region records announcements.",
]);
