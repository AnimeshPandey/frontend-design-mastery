import { fakeClock, settle } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DATA_MB, FILTER_PLANS, createWorkerPool, filterRun, keystrokeShares } from "./web-workers.js";

const clock = fakeClock(0);
const mainPool = createWorkerPool({ size: 1, clock, postMessageMs: 2 });
const workerPool = createWorkerPool({ size: 2, clock, postMessageMs: 2 });

const job = {
  id: "parse-5mb",
  mainBlockedMs: 220,
  payloadBytes: 5_000_000,
  transfer: true,
};

const mainP = mainPool.runOnMain(job);
await settle(clock, mainP, 1000);
const mainBlocked = mainPool.totalMainBlockedMs();

const clock2 = fakeClock(0);
const wp = createWorkerPool({ size: 2, clock: clock2, postMessageMs: 2 });
const workerP = wp.enqueue({ ...job, id: "parse-5mb-w" });
await settle(clock2, workerP, 1000);
const workerBlocked = wp.totalMainBlockedMs();

section("SIMULATION: 5MB JSON parse — main thread vs worker pool");
section("[1/3] Main-thread blocked ms");
table(
  ["path", "mainBlockedMs", "completed"],
  [
    ["main thread", mainBlocked, mainPool.completedCount()],
    ["worker pool", workerBlocked, wp.completedCount()],
  ],
);
section("[2/3] What changed");
section("  Worker path only pays postMessage overhead on the main thread.");
section("  Main path blocks for the full parse cost (220ms model).");
const shares = keystrokeShares(mulberry32(27), 200);
section(`[3/3] Filter-as-you-type over ${DATA_MB} MB of rows: ${shares.length} keystrokes, four places for the data`);
const plans = FILTER_PLANS.map((p) => ({ how: p.how, ...filterRun(shares, p) }));
table(
  ["plan", "main thread blocked per keystroke ms", "keystrokes with a long task", "time to results ms"],
  plans.map((r) => [r.how, String(r.blockedMs), String(r.longTasks), String(r.resultMs)]),
);
result([
  `main blocked ${mainBlocked}ms; worker main blocked ${workerBlocked}ms.`,
  "Same 5MB parse job — worker keeps the UI thread near zero.",
  `${shares.length} keystrokes: main thread ${plans[0]!.blockedMs} ms blocked each; cloning the dataset to a worker ${plans[1]!.blockedMs} ms and ${plans[1]!.resultMs} ms to results; matching rows back ${plans[2]!.blockedMs} ms with ${plans[2]!.longTasks} long tasks; visible rows only ${plans[3]!.blockedMs} ms and 0 long tasks.`,
]);
