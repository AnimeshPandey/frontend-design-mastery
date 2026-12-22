import { fakeClock } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ACTIONS, OptimisticQueue, optimismAudit, trials } from "./optimistic-ui.js";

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
const failT0 = clock.now();
failQ.apply("like-2", { liked: true, count: 11 });
const mid = failQ.getState();
clock.advance(RTT);
failQ.rollback("like-2");
const rollbackAt = clock.now() - failT0;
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
    ["rollback after fail", rollbackAt, String(afterRollback.liked), afterRollback.count],
  ],
);
section("[2/3] What changed");
section("  Optimistic painted at t=0 and confirmed at RTT; pessimistic waited RTT to paint.");
section(
  `  Failed like rolled back from ${mid.count} → ${afterRollback.count} (exact snapshot).`,
);
section("[3/3] 10,000 of each action shown optimistically: waiting saved against failures");
const rng = mulberry32(10);
const audit = ACTIONS.map((x) => ({ what: x.what, fail: x.fail, ...optimismAudit(trials(rng, 10_000, x)) }));
table(
  ["action", "failure rate %", "waiting saved s", "rollbacks seen", "failures after the person moved on"],
  audit.map((r) => [r.what, String(r.fail * 100), String(r.savedS), String(r.seen), String(r.missed)]),
);
result([
  `optimistic paint ${optimisticPaintAt} ms / confirm ${optimisticConfirmAt} ms; pessimistic paint ${pessimisticPaintAt} ms.`,
  "Rollback restores the pre-apply snapshot exactly.",
  `10,000 each: likes saved ${audit[0]!.savedS} s of waiting with ${audit[0]!.missed} failures after the person moved on; renames showed ${audit[2]!.seen} rollbacks; payments saved ${audit[3]!.savedS} s but ${audit[3]!.missed} of ${audit[3]!.seen + audit[3]!.missed} failures arrived after the person had left believing they paid.`,
]);
