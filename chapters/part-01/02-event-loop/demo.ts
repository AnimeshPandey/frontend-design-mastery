import { result, section, table } from "../../../lib/demo-format.js";
import { YIELDS, chunked, classicOrder, runEventLoopModel } from "./event-loop.js";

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
section("[3/3] 2 s of work in 400 chunks of 5 ms: how the loop yields between them");
const yl = YIELDS.map((y) => ({ how: y.how, ...chunked(400, 5, y) }));
table(
  ["between chunks", "total ms", "frames painted", "worst wait for a click (ms)"],
  yl.map((r) => [r.how, String(r.totalMs), String(r.frames), String(r.worstInputMs)]),
);
result([
  `classic order: ${classic.join(" → ")}.`,
  "Microtasks drain before the next macrotask; timeout(0) is not 'immediately'.",
  `a synchronous loop and awaiting between chunks both painted ${yl[0]!.frames} frame and made a click wait ${yl[1]!.worstInputMs} ms; setTimeout(0) painted ${yl[2]!.frames} frames but took ${yl[2]!.totalMs} ms because nested timers are clamped to 4 ms; MessageChannel painted ${yl[3]!.frames} in ${yl[3]!.totalMs} ms.`,
]);
