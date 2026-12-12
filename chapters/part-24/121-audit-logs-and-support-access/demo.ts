import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { PROTECT, RECORD, SUPPORT, actions, protect, record, support, tampers, tickets } from "./audit-logs-and-support-access.js";

section("MODEL: the audit log of a B2B app whose enterprise customers ask who did what, including the vendor's own support staff");

section("[1/3] 100,000 user actions: 70% reads, 20% writes, 10% exports (60% built in the browser); 11% of browser-sent events never arrive");
const as = actions(mulberry32(121), 100_000);
const rc = RECORD.map((p) => ({ how: p.how, ...record(as, p) }));
table(
  ["where audit events come from", "reads missing, per 10,000 actions", "exports missing", "forged events accepted"],
  rc.map((r) => [r.how, r.reads.toFixed(0), r.exports.toFixed(0), r.forged.toFixed(0)]),
);

section("[2/3] 1,000 support tickets that need the customer's data; 5% urgent; on 3% the engineer browses records the ticket does not need");
const ts = tickets(mulberry32(1211), 1_000);
const sp = SUPPORT.map((p) => ({ how: p.how, ...support(ts, p) }));
table(
  ["how support gets in", "actions not under the engineer's name, per 1,000 tickets", "records read outside the ticket", "median minutes waiting for access", "urgent tickets waiting over 30 min"],
  sp.map((r) => [r.how, r.wrongName.toFixed(0), r.outside.toFixed(0), r.wait.toFixed(0), r.urgentLate.toFixed(0)]),
);

section("[3/3] 1,000 insiders who edit or delete audit records to hide what they did; half hold database admin rights");
const tp = tampers(mulberry32(1212), 1_000);
const pr = PROTECT.map((p) => ({ how: p.how, ...protect(tp, p) }));
table(
  ["how the log is protected", "attempts blocked", "detected", "undetected"],
  pr.map((r) => [r.how, String(r.blocked), String(r.detected), String(r.undetected)]),
);

result([
  `browser-sent audit events missed ${rc[0]!.reads.toFixed(0)} reads and ${rc[0]!.exports.toFixed(0)} exports per 10,000 actions and accepted ${rc[0]!.forged.toFixed(0)} forged ones; logging every API call on the server still missed ${rc[2]!.exports.toFixed(0)} exports built in the browser, and building exports on the server missed ${rc[3]!.exports.toFixed(0)}`,
  `a shared admin login and logging in as the customer put ${sp[0]!.wrongName.toFixed(0)} actions per 1,000 tickets under the wrong name, and let engineers read ${sp[0]!.outside.toFixed(0)} and ${sp[1]!.outside.toFixed(0)} records outside the ticket; scoped access the customer approves fixed both but made the median ticket wait ${sp[2]!.wait.toFixed(0)} minutes and ${sp[2]!.urgentLate.toFixed(0)} urgent tickets wait over 30, and break-glass brought that to ${sp[3]!.urgentLate.toFixed(0)}`,
  `with plain rows ${pr[0]!.undetected} of 1,000 tampering insiders went unnoticed; append-only storage blocked ${pr[1]!.blocked} but left ${pr[1]!.undetected} database admins unseen; a hash chain caught the ${pr[2]!.detected} who did not recompute it, and an hourly signed digest kept off-site left ${pr[3]!.undetected} undetected`,
]);
