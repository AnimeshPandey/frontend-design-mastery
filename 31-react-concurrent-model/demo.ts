import { fakeClock } from "../lib/clock.js";
import { result, section, table } from "../lib/demo-format.js";
import { createScheduler, createSuspense } from "./react-concurrent-model.js";

const clock = fakeClock(0);
const sched = createScheduler(clock);
sched.schedule({ id: "transition-list", kind: "transition", workMs: 40 });
sched.schedule({ id: "urgent-click", kind: "urgent", workMs: 5 });
const order = sched.flush();

const sClock = fakeClock(0);
const sus = createSuspense(sClock);
const status1 = sus.read("profile", 100);
sClock.advance(50);
const mid = sus.showingFallback();
const midMs = sus.fallbackVisibleMs();
sClock.advance(50);
const status2 = sus.read("profile", 100);

section("SIMULATION: urgent vs transition ordering; Suspense fallback timing");
section("[1/3] Commit order");
table(
  ["step", "id"],
  order.map((id, i) => [i + 1, id]),
);
section("[2/3] Suspense");
table(
  ["moment", "status/fallback", "fallbackMs"],
  [
    ["t=0 read", status1, 0],
    ["t=50", mid ? "pending" : "ready", midMs],
    ["t=100", status2, sus.fallbackVisibleMs()],
  ],
);
section("[3/3] What the numbers mean");
section("  Urgent updates preempt transitions; Suspense shows fallback for the delay.");
result([
  `commit order: ${order.join(" → ")}; fallback visible ${sus.fallbackVisibleMs()}ms.`,
  "startTransition yields to urgent clicks; Suspense times the fallback.",
]);
