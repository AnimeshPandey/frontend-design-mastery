import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, ROLLOUTS, SOURCES, checks, coverage, mistakes, pages, rollout, routes } from "./security-headers-as-code.js";

section("MODEL: one product with 400 routes behind a CDN, eight required security headers, and 300 changes a year");

section("[1/3] Where the headers are defined: route-days with a missing or weakened header over a year");
const rs = routes(mulberry32(141), 400, 300);
const cv = SOURCES.map((s) => ({ how: s.how, ...coverage(rs, s) }));
table(
  ["where headers come from", "route-days with a gap", "routes with a gap at the yearly audit"],
  cv.map((r) => [r.how, String(r.gapDays), String(r.openAtEnd)]),
);

section("[2/3] 60 header mistakes made in a year: which checks catch them");
const ms = mistakes(mulberry32(1411), 60);
const ck = CHECKS.map((c) => ({ how: c.how, ...checks(ms, c) }));
table(
  ["checks", "mistakes that reached production", "days live in total"],
  ck.map((r) => [r.how, String(r.shipped), String(r.daysLive)]),
);

section("[3/3] Rolling out a strict, nonce-based CSP on 250 HTML pages");
const ps = pages(mulberry32(1412), 250);
const ro = ROLLOUTS.map((r) => ({ how: r.how, ...rollout(ps, r) }));
table(
  ["rollout", "page views broken", "reports to triage", "days until every page enforces"],
  ro.map((r) => [r.how, String(r.broken), String(r.reports), String(r.days)]),
);

result([
  `hand-written headers left ${cv[0]!.gapDays} route-days with a gap and ${cv[0]!.openAtEnd} routes open at the audit; shared middleware ${cv[1]!.gapDays} and ${cv[1]!.openAtEnd}, mostly static files and error pages; one compiled policy ${cv[2]!.gapDays} and ${cv[2]!.openAtEnd}; a daily production scan ${cv[3]!.gapDays}`,
  `review by eye let ${ck[0]!.shipped} of 60 mistakes reach production for ${ck[0]!.daysLive} days; a typed policy with a linter ${ck[1]!.shipped} for ${ck[1]!.daysLive}; a CI test of every response type ${ck[2]!.shipped} for ${ck[2]!.daysLive}; a production scan ${ck[3]!.shipped} for ${ck[3]!.daysLive} days, catching cached nonces and stripped headers the next day`,
  `enforcing at once broke ${ro[0]!.broken} page views; 2 days of report-only ${ro[1]!.broken}; 14 days ${ro[2]!.broken} but left ${ro[2]!.reports} reports to triage; filtering extension noise and enforcing each page after 7 quiet days broke ${ro[3]!.broken} with ${ro[3]!.reports} reports, finishing on day ${ro[3]!.days}`,
]);
