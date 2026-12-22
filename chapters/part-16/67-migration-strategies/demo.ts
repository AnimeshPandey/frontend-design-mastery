import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { PAGE_LOAD_MS, SLICES, STAY, makeRoutes, sections, seams, simulate, type Strategy } from "./migration-strategies.js";

const ROUTES = 200;
const SPRINTS = 12;
const PER_SPRINT = Math.ceil(ROUTES / SPRINTS);
const DEFECTS = 0.08;
const CANARY = 0.05;
const SEEDS = 500;
const SECTIONS = 10;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

const strategies: Array<{ name: string; s: Strategy }> = [
  { name: `big bang, everything at sprint ${SPRINTS}`, s: { order: "listed", bigBang: true, canary: 1 } },
  { name: "strangler, routes in listed order", s: { order: "listed", bigBang: false, canary: 1 } },
  { name: "strangler, busiest routes first", s: { order: "busiest", bigBang: false, canary: 1 } },
  { name: `strangler, busiest first, ${CANARY * 100}% canary`, s: { order: "busiest", bigBang: false, canary: CANARY } },
];

const rng = mulberry32(67);
const routes = makeRoutes(rng, ROUTES, DEFECTS);
const area = sections(rng, ROUTES, SECTIONS);
const defects = routes.filter((r) => r.defect);
const one = strategies.map(({ name, s }) => ({ name, o: simulate(routes, PER_SPRINT, s, SPRINTS) }));

section(`MODEL: ${ROUTES} routes with Zipf-shaped traffic, ${SPRINTS} sprints of ${PER_SPRINT} routes; ${defects.length} migrated routes have a regression (${pct(defects.reduce((s, r) => s + r.traffic, 0))} of traffic)`);
section("[1/3] One migration");
table(
  ["strategy", "first route live", "traffic moved by sprint 3", "mean traffic moved", "routes in flight", "worst traffic hitting regressions at once", "routes per rollback"],
  one.map(({ name, o }) => [name, `sprint ${o.firstLive}`, pct(o.migratedBy[2]!), pct(o.meanMigrated), o.maxInFlight, pct(o.worstExposure), o.rollbackRoutes]),
);

const many = strategies.map(({ name, s }) => {
  const worst: number[] = [];
  for (let seed = 0; seed < SEEDS; seed++) worst.push(simulate(makeRoutes(mulberry32(seed), ROUTES, DEFECTS), PER_SPRINT, s, SPRINTS).worstExposure);
  worst.sort((a, b) => a - b);
  return { name, median: worst[SEEDS >> 1]!, p95: worst[Math.floor(SEEDS * 0.95)]! };
});
section(`[2/3] ${SEEDS} migrations with different regressions: worst traffic hitting regressions at once`);
table(
  ["strategy", "median", "95th percentile"],
  many.map((m) => [m.name, pct(m.median), pct(m.p95)]),
);

const sliced = SLICES.map((sl) => ({ how: sl.how, ...seams(routes, area, PER_SPRINT, sl, SPRINTS) }));
section(`[3/3] Navigations that cross between the apps, each a full page load: ${SECTIONS} sections, ${STAY * 10} in 10 next pages in the same section, ${PAGE_LOAD_MS} ms per page load`);
table(
  ["slicing", "mean traffic moved", "navigations crossing (mean)", "navigations crossing (worst sprint)", "extra wait per 1,000 navigations"],
  sliced.map((r) => [r.how, pct(r.meanMoved), pct(r.meanPageLoads), pct(r.worstPageLoads), `${r.waitPer1000} s`]),
);

const [bang, listed, busiest, canary] = one.map((r) => r.o);
result([
  `${ROUTES} routes over ${SPRINTS} sprints: big bang puts its first route live at sprint ${bang!.firstLive} and ships all ${defects.length} regressions at once (${pct(bang!.worstExposure)} of traffic); the strangler goes live at sprint ${listed!.firstLive} with ${listed!.maxInFlight} routes in flight.`,
  `busiest-first moves ${pct(busiest!.migratedBy[2]!)} of traffic by sprint 3 against ${pct(listed!.migratedBy[2]!)} in listed order; a ${CANARY * 100}% canary cuts its worst exposure from ${pct(busiest!.worstExposure)} to ${pct(canary!.worstExposure)}.`,
  `rolling back a regression is ${listed!.rollbackRoutes} route's flag instead of reverting all ${bang!.rollbackRoutes}; across ${SEEDS} migrations the 95th-percentile worst exposure is ${pct(many[0]!.p95)} for big bang, ${pct(many[3]!.p95)} with the canary.`,
  `full page loads between apps: listed order ${pct(sliced[1]!.meanPageLoads)} of navigations, busiest routes first ${pct(sliced[2]!.meanPageLoads)} (${pct(sliced[2]!.worstPageLoads)} in its worst sprint), busiest section first ${pct(sliced[3]!.meanPageLoads)} (${pct(sliced[3]!.worstPageLoads)}) while still moving ${pct(sliced[3]!.meanMoved)} of traffic on average against ${pct(sliced[2]!.meanMoved)}.`,
]);
