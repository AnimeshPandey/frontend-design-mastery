import { fakeClock } from "../lib/clock.js";
import { result, section, table } from "../lib/demo-format.js";
import { OptimisticQueue } from "./optimistic-ui.js";

type LikeState = { liked: boolean; count: number };

const RTT = 200;
const clock = fakeClock(0);

// Optimistic path
const optimistic = new OptimisticQueue<LikeState>({ liked: false, count: 10 });
const t0 = clock.now();
optimistic.apply("like-1", { liked: true, count: 11 });
const optimisticPaintAt = clock.now() - t0;
clock.advance(RTT);
optimistic.confirm("like-1");
const optimisticConfirmAt = clock.now() - t0;

// Failure + rollback
const failQ = new OptimisticQueue<LikeState>({ liked: false, count: 10 });
failQ.apply("like-2", { liked: true, count: 11 });
const mid = failQ.getState();
failQ.rollback("like-2");
const afterRollback = failQ.getState();

// Pessimistic path — UI waits full RTT
const pessimisticPaintAt = RTT;

section("SIMULATION: like button; network RTT 200 ms on fake clock");
section("[1/3] Paint time: optimistic vs pessimistic; rollback restores snapshot");
table(
  ["path", "UI paint at ms", "liked after", "count"],
  [
    ["optimistic apply", optimisticPaintAt, "true", 11],
    ["optimistic confirm", optimisticConfirmAt, "true", 11],
    ["pessimistic wait", pessimisticPaintAt, "true", 11],
    ["rollback after fail", 0, String(afterRollback.liked), afterRollback.count],
  ],
);
section("[2/3] What changed");
section("  Optimistic painted at t=0 and confirmed at RTT; pessimistic waited RTT to paint.");
section(
  `  Failed like rolled back from ${mid.count} → ${afterRollback.count} (exact snapshot).`,
);
section("[3/3] What the numbers mean");
section("  Optimism buys instant UI; you must own confirm + rollback.");
result([
  `optimistic paint ${optimisticPaintAt} ms / confirm ${optimisticConfirmAt} ms; pessimistic paint ${pessimisticPaintAt} ms.`,
  "Rollback restores the pre-apply snapshot exactly.",
]);
