import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DAYS, REVOKE, SYNC, WRITES, exits, exposure, onlineDays, revoke, staleEdits, workspace, writes } from "./authorization-in-sync-engines.js";

section("MODEL: a project tool with a local database on every device: 200 people, 40 projects, 60,000 rows, one year");

section("[1/3] Read rules: rows on a device that its user may not read");
const ws = workspace(mulberry32(143), 200, 40, 60_000);
const ex = SYNC.map((s) => ({ how: s.how, ...exposure(ws, s) }));
table(
  ["what reaches the device", "rows per device its user may not read (average day)", "rows synced per device", "longest a left project stayed (days)"],
  ex.map((r) => [r.how, String(r.notAllowed), String(r.synced), String(r.longest)]),
);

section("[2/3] Revocation: 300 leavers and 60 lost devices in a company of 2,000");
const es = exits(mulberry32(1431), 300, 60);
const rng = mulberry32(1432);
const staff = Array.from({ length: 2_000 }, () => onlineDays(rng, DAYS, 0.02, 2));
const rv = REVOKE.map((r) => ({ how: r.how, ...revoke(es, staff, r) }));
table(
  ["revocation", "device-days readable after access ended", "devices readable after a week", "staff days offline without their data"],
  rv.map((r) => [r.how, String(r.readable), String(r.afterWeek), String(r.locked)]),
);

section("[3/3] Writes: edits queued offline across a loss of access, plus 400 forged writes from a removed member");
const st = staleEdits(ws);
const wr = WRITES.map((w) => ({ how: w.how, ...writes(st, 400, w) }));
table(
  ["server rule", "writes applied without access", "of them forged", "honest edits lost", "edits left as drafts"],
  wr.map((r) => [r.how, String(r.applied), String(r.forged), String(r.lost), String(r.drafts)]),
);

result([
  `syncing the whole workspace left ${ex[0]!.notAllowed} rows a day on each device that its user may not read; filtering at subscribe time ${ex[1]!.notAllowed}, kept for up to ${ex[1]!.longest} days; removals with a stale search index ${ex[2]!.notAllowed}; removals that purge every local copy ${ex[3]!.notAllowed}, the longest ${ex[3]!.longest} days on a device that was offline`,
  `doing nothing left ${rv[0]!.readable} device-days of readable data after access ended; deleting on logout ${rv[1]!.readable}; deleting when the server refuses the next sync ${rv[2]!.readable}, with ${rv[2]!.afterWeek} devices still readable after a week; a 7-day key lease ${rv[3]!.readable} for ${rv[3]!.locked} staff days offline without data; a 1-day lease ${rv[4]!.readable} for ${rv[4]!.locked}`,
  `trusting the client applied ${wr[0]!.applied} writes from people without access, ${wr[0]!.forged} forged; checking the client's claimed time still applied ${wr[1]!.forged} forged writes; re-checking now and rolling back lost ${wr[2]!.lost} honest edits; keeping them as drafts lost none and left ${wr[3]!.drafts} to resolve`,
]);
