import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { POLICIES, renderPages, simulate, type Scenario } from "./client-resilience-patterns.js";

const scenario: Scenario = { durationMs: 180_000, perSecond: 50, incident: [60_000, 120_000], incidentFailRate: 0.9, baseFailRate: 0.01 };
const rows = POLICIES.map((p) => ({ name: p.name, ...simulate(mulberry32(42), p, scenario) }));
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

const PAGES = 10_000;
const WIDGETS = 12;
const pages = renderPages(mulberry32(7), PAGES, WIDGETS, 0.02);

section("MODEL: 50 requests/s for 3 minutes; the dependency fails 90% of calls from 60 s to 120 s, 1% otherwise");
section("[1/2] Calls to the failing dependency during the incident");
table(
  ["policy", "calls per request", "success in incident", "success overall"],
  rows.map((r) => [r.name, `${r.amplification.toFixed(2)}×`, pct(r.incidentSuccess), pct(r.overallSuccess)]),
);
section(`[2/2] ${PAGES.toLocaleString("en-US")} page loads, ${WIDGETS} widgets, each widget throws on 2% of renders`);
table(
  ["error boundary", "pages blanked", "widget slots lost"],
  [
    ["one around the page", pages.blankPages, pct(pages.pageLevelLost)],
    ["one per widget region", 0, pct(pages.regionLost)],
  ],
);
const naive = rows[1]!;
const both = rows[3]!;
result([
  `incident: 3 retries each send ${naive.amplification.toFixed(2)}× calls to a failing dependency; budget + breaker send ${both.amplification.toFixed(2)}×.`,
  `error boundaries: a page-level boundary blanks ${pct(pages.blankPages / PAGES)} of loads; region boundaries lose ${pct(pages.regionLost)} of widgets.`,
]);
