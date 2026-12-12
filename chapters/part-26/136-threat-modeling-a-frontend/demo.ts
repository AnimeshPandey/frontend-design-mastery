import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CADENCE, DAYS_PER_YEAR, FINDERS, ORDERS, burnDown, cadence, changes, find, loss, threats } from "./threat-modeling-a-frontend.js";

section("MODEL: a SaaS frontend (SPA, backend for frontend, CDN, third-party scripts, uploads, embeds) and one security team");

const ts = threats(mulberry32(136), 60);
const total = Math.round(ts.reduce((s, t) => s + loss(t), 0));
section(`[1/3] 60 known threats worth $${total}k of expected loss a year, ${DAYS_PER_YEAR} engineer-days to fix them this year`);
const bd = ORDERS.map((o) => ({ how: o.how, ...burnDown(ts, o) }));
table(
  ["fix order", "expected loss this year ($k)", "threats fixed", "expected loss left next year ($k)"],
  bd.map((r) => [r.how, String(r.yearLoss), String(r.fixed), String(r.left)]),
);

section("[2/3] Finding the threats in the first place: 40 real threats, one draw each");
const real = threats(mulberry32(1361), 40);
const rd = mulberry32(1362);
const draws = real.map(() => rd.next());
const realLoss = Math.round(real.reduce((s, t) => s + loss(t), 0));
const fd = FINDERS.map((f) => ({ how: f.how, ...find(real, draws, f) }));
table(
  ["method", "threats found of 40", "expected loss of the ones missed ($k a year)"],
  fd.map((r) => [r.how, String(r.found), String(r.missedLoss)]),
);

section("[3/3] 300 changes ship in a year; some add a new threat");
const cs = changes(mulberry32(1363), 300);
const added = cs.filter((c) => c.addsThreat).length;
const cd = CADENCE.map((c) => ({ how: c.how, ...cadence(cs, c) }));
table(
  ["when the team models", "threat-days open", "new threats unseen at year end", "hours spent"],
  cd.map((r) => [r.how, String(r.threatDays), String(r.openAtYearEnd), String(r.hours)]),
);

result([
  `the pen test's order cost $${bd[0]!.yearLoss}k of expected loss this year and fixed ${bd[0]!.fixed} threats; impact first $${bd[1]!.yearLoss}k; expected loss first $${bd[2]!.yearLoss}k; loss per engineer-day $${bd[3]!.yearLoss}k with ${bd[3]!.fixed} fixed and $${bd[3]!.left}k left, against $${total}k if nothing is fixed`,
  `a Top 10 checklist found ${fd[0]!.found} of 40 threats and missed $${fd[0]!.missedLoss}k a year; a data-flow diagram found ${fd[1]!.found} and missed $${fd[1]!.missedLoss}k; adding abuse cases found ${fd[2]!.found} and missed $${fd[2]!.missedLoss}k of $${realLoss}k`,
  `${added} of 300 changes added a threat; a yearly review left them open ${cd[0]!.threatDays} threat-days for ${cd[0]!.hours} hours; a question on every pull request ${cd[1]!.threatDays} threat-days with ${cd[1]!.openAtYearEnd} never seen, for ${cd[1]!.hours} hours; boundary-triggered sessions ${cd[2]!.threatDays} threat-days for ${cd[2]!.hours} hours`,
]);
