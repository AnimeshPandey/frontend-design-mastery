import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { OVERLOAD_POLICIES, POLICIES, SLOWDOWN, overload, renderPages, simulate, type Scenario } from "./client-resilience-patterns.js";

const scenario: Scenario = { durationMs: 180_000, perSecond: 50, incident: [60_000, 120_000], incidentFailRate: 0.9, baseFailRate: 0.01 };
const rows = POLICIES.map((p) => ({ name: p.name, ...simulate(mulberry32(42), p, scenario) }));
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

const PAGES = 10_000;
const WIDGETS = 12;
const pages = renderPages(mulberry32(7), PAGES, WIDGETS, 0.02);

section("MODEL: 50 requests/s for 3 minutes; the dependency fails 90% of calls from 60 s to 120 s, 1% otherwise");
section("[1/3] Calls to the failing dependency during the incident");
table(
  ["policy", "calls per request", "success in incident", "success overall"],
  rows.map((r) => [r.name, `${r.amplification.toFixed(2)}×`, pct(r.incidentSuccess), pct(r.overallSuccess)]),
);
section(`[2/3] ${PAGES.toLocaleString("en-US")} page loads, ${WIDGETS} widgets, each widget throws on 2% of renders`);
table(
  ["error boundary", "pages blanked", "widget slots lost"],
  [
    ["one around the page", pages.blankPages, pct(pages.pageLevelLost)],
    ["one per widget region", 0, pct(pages.regionLost)],
  ],
);
section("[3/3] Failures caused by load, 2 minutes at 50 requests/s: the dependency serves 70 calls/s, only 20 from 30 s to 40 s; calls queue and time out after 1 s");
const slow = OVERLOAD_POLICIES.map((p) => ({ how: p.how, ...overload(mulberry32(53), p, SLOWDOWN) }));
const down = (s: number | null) => (s === null ? "never" : `${s} s`);
table(
  ["policy", "calls/s after 40 s", "time to recover after 40 s", "success", "server time on dead calls"],
  slow.map((r) => [r.how, r.callsPerSecondAfter.toFixed(1), down(r.downAfterS), pct(r.success), pct(r.wasted)]),
);
const naive = rows[1]!;
const both = rows[3]!;
result([
  `incident: 3 retries each send ${naive.amplification.toFixed(2)}× calls to a failing dependency; budget + breaker send ${both.amplification.toFixed(2)}×.`,
  `error boundaries: a page-level boundary blanks ${pct(pages.blankPages / PAGES)} of loads; region boundaries lose ${pct(pages.regionLost)} of widgets.`,
  `slowdown: no retries recovers ${down(slow[0]!.downAfterS)} after capacity returns; 3 retries send ${slow[1]!.callsPerSecondAfter.toFixed(0)} calls/s with or without backoff and never recover; a budget ${down(slow[3]!.downAfterS)}; budget + breaker ${down(slow[4]!.downAfterS)}.`,
]);
