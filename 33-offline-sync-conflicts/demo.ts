import { result, section, table } from "../lib/demo-format.js";
import { createOfflineSync } from "./offline-sync-conflicts.js";

const sync = createOfflineSync();
sync.setServer("doc", 1, "server-v1");

for (let i = 0; i < 9; i++) {
  sync.enqueue({
    idempotencyKey: `k${i}`,
    entityId: `row-${i}`,
    baseVersion: 0,
    value: `v${i}`,
  });
}
// conflicting write on doc (base stale)
sync.enqueue({
  idempotencyKey: "k-conflict",
  entityId: "doc",
  baseVersion: 0,
  value: "client-stale",
});
// duplicate enqueue same key
sync.enqueue({
  idempotencyKey: "k0",
  entityId: "row-0",
  baseVersion: 0,
  value: "dup",
});

const first = sync.replay();
// replay duplicate key again should skip
sync.enqueue({
  idempotencyKey: "k0",
  entityId: "row-0",
  baseVersion: 1,
  value: "again",
});
const second = sync.replay();

section("SIMULATION: 10 offline writes — replay, conflict, idempotency");
section("[1/3] Replay");
table(
  ["pass", "applied", "conflicts", "duplicatesSkipped"],
  [
    ["first", first.applied, first.conflicts, first.duplicatesSkipped],
    ["second", second.applied, second.conflicts, second.duplicatesSkipped],
  ],
);
section("[2/3] Conflicts");
section(`  conflict count total: ${sync.conflictList().length}`);
section(`  outbox remaining: ${sync.outboxSize()}`);
section("[3/3] What the numbers mean");
section("  Idempotency keys prevent double apply; version mismatch → conflict UI.");
result([
  `applied ${first.applied}; conflicts ${first.conflicts}; dup skipped on enqueue/replay.`,
  "Outbox replays offline mutations once; conflicts surface by version.",
]);
