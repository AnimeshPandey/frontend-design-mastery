import { result, section, table } from "../lib/demo-format.js";
import { classicOrder, runEventLoopModel } from "./event-loop.js";

const classic = classicOrder();

const withNested = runEventLoopModel([
  { kind: "sync", label: "script-start" },
  { kind: "macrotask", label: "timeout-A", delayMs: 0 },
  { kind: "promise", label: "micro-1" },
  { kind: "promise", label: "micro-2" },
  { kind: "macrotask", label: "timeout-B", delayMs: 0 },
  { kind: "sync", label: "script-end" },
]);

section("SIMULATION: sync + Promise.then + setTimeout(0) on a model event loop");
section("[1/3] Classic interview order");
table(
  ["step", "label"],
  classic.map((label, i) => [i + 1, label]),
);
section("[2/3] Two timeouts and two microtasks scheduled from one script");
table(
  ["phase", "labels"],
  [
    ["observed order", withNested.order.join(" → ")],
    ["macrotasks queued", withNested.macrotaskCount],
    ["microtasks queued", withNested.microtaskCount],
  ],
);
section("[3/3] What the numbers mean");
section("  After the script task, every microtask runs before the next macrotask.");
section("  setTimeout(0) is a macrotask — it loses to Promise.then.");
result([
  `classic order: ${classic.join(" → ")}.`,
  "Microtasks drain before the next macrotask; timeout(0) is not 'immediately'.",
]);
