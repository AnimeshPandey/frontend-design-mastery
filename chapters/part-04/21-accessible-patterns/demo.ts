import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ANNOUNCERS, announceRun, burstyEvents, createFocusTrap, createLiveRegion } from "./accessible-patterns.js";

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
section("[3/3] 30 minutes of bursty notifications read by a screen reader");
const events = burstyEvents(mulberry32(21), 30);
const said = ANNOUNCERS.map((x) => ({ how: x.how, ...announceRun(events, x) }));
table(
  ["announcing", "utterances", "seconds of speech", "mean delay ms", "events never conveyed"],
  said.map((r) => [r.how, String(r.utterances), String(r.speechS), String(r.meanDelayMs), String(r.lost)]),
);
result([
  `cycle ${sequence.join("→")}; restored=${restored}; announcements=${live.log.length}.`,
  "Open modal → Tab cycles inside; close → focus restored; polite live region records announcements.",
  `${events.length} notifications: announcing each took ${said[0]!.speechS} s of speech and ${said[0]!.meanDelayMs} ms of delay on average; replacing the text dropped ${said[1]!.lost}; a count after 1 s of quiet ${said[2]!.speechS} s in ${said[2]!.utterances} utterances; the first message then a count ${said[3]!.meanDelayMs} ms.`,
]);
