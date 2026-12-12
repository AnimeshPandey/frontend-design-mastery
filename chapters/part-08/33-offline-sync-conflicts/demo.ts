import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { FIELDS, RECORDS, createOfflineSync, reconnect, teamEdits, userEdits } from "./offline-sync-conflicts.js";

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
const rng = mulberry32(33);
const mine = userEdits(rng, 30);
const team = teamEdits(rng, 60, 72);
section(`[3/3] 30 offline edits on ${RECORDS} records of ${FIELDS} fields while the team makes 60 edits an hour`);
const spans = [0.25, 1, 8, 72].map((h) => ({ h, ...reconnect(mine, team, h) }));
table(
  ["offline for", "autosaves queued", "writes after compaction", "conflicts, version per record", "conflicts, version per field"],
  spans.map((r) => [r.h < 1 ? `${r.h * 60} min` : `${r.h} h`, String(r.saved), String(r.compacted), String(r.recordConflicts), String(r.fieldConflicts)]),
);
result([
  `applied ${first.applied}; conflicts ${first.conflicts}; dup skipped on enqueue/replay.`,
  "Outbox replays offline mutations once; conflicts surface by version.",
  `${spans[0]!.saved} autosaves compacted to ${spans[0]!.compacted} writes; after 1 h offline a record version flagged ${spans[1]!.recordConflicts} conflicts and a field version ${spans[1]!.fieldConflicts}; after 8 h ${spans[2]!.recordConflicts} and ${spans[2]!.fieldConflicts}; after 3 days ${spans[3]!.recordConflicts} and ${spans[3]!.fieldConflicts}.`,
]);
