import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { MEMBERSHIP, RECOVERY, SEARCH, groups, libraries, membership, people, recover, search } from "./end-to-end-encryption-in-web-apps.js";

section("MODEL: an end-to-end encrypted workspace (notes, files and chat) used in the browser on several devices");

section("[1/3] 10,000 people over two years; 12% lose every device at once; 30% of passwords fall to offline guessing after a server breach");
const ps = people(mulberry32(125), 10_000);
const rc = RECOVERY.map((p) => ({ how: p.how, ...recover(ps, p) }));
table(
  ["how keys are backed up", "people who lose their data", "people a server breach exposes", "server can read content"],
  rc.map((r) => [r.how, String(r.lost), String(r.exposed), r.serverReads ? "yes" : "no"]),
);

section("[2/3] 1,000 groups of 3 to 5,000 members for a year; a quarter of members leave; one device's keys stolen unnoticed in 10% of groups");
const gs = groups(mulberry32(1251), 1_000);
const mb = MEMBERSHIP.map((p) => ({ how: p.how, ...membership(gs, p) }));
table(
  ["how the group key changes", "encryptions per removal, 5,000 members", "encryptions per group a year", "messages each removed member can read", "messages readable with stolen keys"],
  mb.map((r) => [r.how, String(r.largest), r.encryptions.toFixed(0), r.afterRemoval.toFixed(0), r.afterTheft.toFixed(0)]),
);

section("[3/3] 1,000 people sign in on a new device with 100 to 100,000 documents each");
const ls = libraries(mulberry32(1252), 1_000);
const se = SEARCH.map((p) => ({ how: p.how, ...search(ls, p) }));
const min = (m: number) => (Number.isFinite(m) ? m.toFixed(2) : "never");
table(
  ["how search works", "server can read content", "median minutes to full search", "95th percentile", "documents searchable in the first hour"],
  se.map((r) => [r.how, r.serverReads ? "yes" : "no", min(r.median), min(r.p95), `${r.firstHour.toFixed(1)}%`]),
);

result([
  `with no backup ${rc[0]!.lost} of 10,000 people lost their data; a server copy lost none but a breach exposed all ${rc[1]!.exposed}; a password-derived backup lost ${rc[2]!.lost} and exposed ${rc[2]!.exposed}; a passkey-wrapped backup lost ${rc[3]!.lost} and exposed none`,
  `never rotating let each removed member read ${mb[0]!.afterRemoval.toFixed(0)} later messages; re-encrypting to every member cost ${mb[1]!.largest} encryptions per removal in a 5,000-member group against ${mb[2]!.largest} for a ratchet tree; only weekly self-updates cut messages readable with stolen keys from ${mb[2]!.afterTheft.toFixed(0)} to ${mb[3]!.afterTheft.toFixed(0)}`,
  `server search over plaintext was ready at once; searching only opened documents covered ${se[1]!.firstHour.toFixed(1)}% in the first hour; rebuilding the index in a worker took a median ${se[2]!.median.toFixed(2)} minutes (${se[2]!.p95.toFixed(2)} at the 95th percentile); a shared encrypted index took ${se[3]!.median.toFixed(2)}`,
]);
