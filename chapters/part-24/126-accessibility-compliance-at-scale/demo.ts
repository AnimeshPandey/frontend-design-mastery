import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECT, REPORT, TRIAGE, backlog, breaks, detect, issues, report, triage } from "./accessibility-compliance-at-scale.js";

section("MODEL: a SaaS product with 400 screens and 30 teams, sold to EU businesses (European Accessibility Act) and US public bodies (ADA Title II)");

section("[1/3] 1,000 accessibility issues a year; 57% of the kind automated rules find; half from hand-built widgets; 20% block a task");
const is = issues(mulberry32(126), 1_000);
const de = DETECT.map((p) => ({ how: p.how, ...detect(is, p) }));
table(
  ["how issues are caught", "issues that reach users", "days each issue is live, average", "blocking issues live over 30 days"],
  de.map((r) => [r.how, String(r.shipped), r.avg.toFixed(1), String(r.longBlocking)]),
);

section("[2/3] a backlog of 1,000 open issues and 120 engineer-days for the quarter");
const bs = backlog(mulberry32(1261), 1_000);
const tr = TRIAGE.map((p) => ({ how: p.how, ...triage(bs, p) }));
table(
  ["which issues are fixed first", "issues fixed", "sessions a day still blocked", "impact left, share of start"],
  tr.map((r) => [r.how, String(r.fixed), r.blockedSessions.toFixed(0), `${(r.impactLeft * 100).toFixed(1)}%`]),
);

section("[3/3] two years of releases every 14 days; each breaks a criterion the conformance report claims with chance 30%");
const br = breaks(mulberry32(1262), 2);
const rp = REPORT.map((p) => ({ how: p.how, ...report(br, p, 2) }));
table(
  ["how the conformance report is kept", "days of false claims a year", "false claims on a typical day", "longest false claim, days"],
  rp.map((r) => [r.how, r.falseDays.toFixed(0), r.onAnyDay.toFixed(2), r.longest.toFixed(0)]),
);

result([
  `a yearly audit alone let ${de[0]!.shipped} issues reach users for ${de[0]!.avg.toFixed(1)} days on average; automated rules on every pull request cut that to ${de[1]!.shipped}; shared components to ${de[2]!.shipped}; a manual pass on changed flows each release cut the average to ${de[3]!.avg.toFixed(1)} days and blocking issues live over 30 days from ${de[0]!.longBlocking} to ${de[3]!.longBlocking}`,
  `with 120 engineer-days, fixing the cheapest issues closed ${tr[2]!.fixed} but left ${tr[2]!.blockedSessions.toFixed(0)} sessions a day blocked; fixing blocked tasks on the busiest flows first closed ${tr[3]!.fixed} and left ${tr[3]!.blockedSessions.toFixed(0)}`,
  `a report written once carried ${rp[0]!.falseDays.toFixed(0)} days of false claims a year and a yearly review ${rp[1]!.falseDays.toFixed(0)}; regenerating it from automated results alone still carried ${rp[2]!.falseDays.toFixed(0)}, because most broken criteria need a person to notice; adding a manual checklist each release cut it to ${rp[3]!.falseDays.toFixed(0)}`,
]);
