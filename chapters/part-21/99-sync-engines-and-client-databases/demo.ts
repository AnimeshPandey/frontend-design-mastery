import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { BOOTSTRAPS, ISSUES, SYNCS, boot, session, sync, views, writeRows } from "./sync-engines-and-client-databases.js";

section("MODEL: an issue tracker that keeps a local copy of the workspace, applies edits at once and syncs with the server");

const mb = (b: number) => `${(b / 1_000_000).toFixed(1)} MB`;
section("[1/3] Bootstrap: a 50,000-issue workspace, then 50 navigations 8 s apart, averaged over 200 people on 20 Mbit/s");
const vs = views(mulberry32(99));
const navs = Array.from({ length: 200 }, (_, i) => session(mulberry32(990 + i), vs));
const boots = BOOTSTRAPS.map((how) => {
  const rs = navs.map((n) => boot(n, how));
  const avg = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
  return { how, firstBytes: avg((r) => r.firstBytes), firstMs: avg((r) => r.firstMs), waits: avg((r) => r.waits), waitMs: avg((r) => r.waitMs), bytes: avg((r) => r.bytes), stored: avg((r) => r.stored) };
});
table(
  ["strategy", "downloaded before the first screen", "first screen", "navigations that waited", "total waiting", "downloaded in the session", "stored on the device"],
  boots.map((b) => [b.how, mb(b.firstBytes), `${(b.firstMs / 1000).toFixed(2)} s`, b.waits.toFixed(1), `${(b.waitMs / 1000).toFixed(1)} s`, mb(b.bytes), mb(b.stored)]),
);

section("[2/3] Pending edits: one person edits 10 busy issues while others edit them too, 2,000 ticks, the server confirms after 5 ticks");
const syncs = SYNCS.map((how) => ({ how, ...sync(mulberry32(991), how, 2000) }));
table(
  ["strategy", "renders out of step with the server plus your pending edits", "renders where your own edit vanished", "writes that overwrote someone else's edit", "estimate points lost on the server"],
  syncs.map((s) => [s.how, s.outOfStep, s.vanished, s.overwrites, s.pointsLost]),
);

section(`[3/3] Writing ${ISSUES.toLocaleString("en-US")} synced rows to IndexedDB: 1.5 ms per transaction, 0.02 ms per row`);
const batches = [1, 50, 500, 5_000, ISSUES];
const writes = batches.map((b) => ({ b, ...writeRows(ISSUES, b) }));
table(
  ["rows per transaction", "transactions", "time to write", "longest a read waits", "rows redone if the tab closes mid-sync"],
  writes.map((w) => [w.b, w.transactions, `${(w.ms / 1000).toFixed(2)} s`, `${w.readWaitMs.toFixed(1)} ms`, w.redo]),
);

result([
  `downloading the whole workspace first shows the first screen after ${(boots[0]!.firstMs / 1000).toFixed(1)} s; loading the first view first, ${(boots[1]!.firstMs / 1000).toFixed(2)} s with ${boots[1]!.waits.toFixed(1)} waits later; query-driven sync, the same first screen, ${boots[2]!.waits.toFixed(1)} waits and ${mb(boots[2]!.stored)} stored instead of ${mb(boots[0]!.stored)}`,
  `sending new values overwrote someone else's edit ${syncs[0]!.overwrites} times and lost ${syncs[0]!.pointsLost} estimate points on the server; sending operations, never`,
  `replacing rows on each poke made your own edit vanish in ${syncs[1]!.vanished} renders; rebasing pending edits on the server's state, ${syncs[2]!.vanished}, and out of step in ${syncs[2]!.outOfStep}`,
  `one row per transaction takes ${(writes[0]!.ms / 1000).toFixed(1)} s for ${ISSUES} rows; batches of 500, ${(writes[2]!.ms / 1000).toFixed(2)} s with reads waiting at most ${writes[2]!.readWaitMs.toFixed(1)} ms; one transaction, ${(writes[4]!.ms / 1000).toFixed(2)} s but reads wait ${writes[4]!.readWaitMs.toFixed(0)} ms`,
]);
