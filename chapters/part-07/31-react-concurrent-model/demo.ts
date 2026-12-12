import { fakeClock } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { FILTER_UPDATES, createScheduler, createSuspense, typing, typingRun } from "./react-concurrent-model.js";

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
const session = typing(mulberry32(31), 200);
const keyCount = session.reduce((n, w) => n + w.length, 0);
section(`[3/3] Typing ${session.length} words (${keyCount} keys) into a filter over a heavy list`);
const updates = FILTER_UPDATES.map((u) => ({ how: u.how, ...typingRun(session, u) }));
table(
  ["list update", "input delay p75 ms", "results after the last key ms", "render work for replaced queries s"],
  updates.map((r) => [r.how, String(r.inputP75), String(r.resultsMs), String(r.wastedS)]),
);
result([
  `commit order: ${order.join(" → ")}; fallback visible ${sus.fallbackVisibleMs()}ms.`,
  "startTransition yields to urgent clicks; Suspense times the fallback.",
  `${keyCount} keys: setState held input ${updates[0]!.inputP75} ms p75; debounce showed results ${updates[1]!.resultsMs} ms after the last key; a transition ${updates[2]!.resultsMs} ms with input at ${updates[2]!.inputP75} ms but ${updates[2]!.wastedS} s of render work for replaced queries; memoized rows ${updates[3]!.resultsMs} ms and ${updates[3]!.wastedS} s.`,
]);
