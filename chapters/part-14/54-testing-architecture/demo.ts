import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import {
  RACE_FAIL_RATE,
  RACE_GATES,
  detectFlaky,
  evaluateGate,
  greedy,
  intermittentBug,
  makeSuite,
  roundRobin,
  testDurations,
} from "./testing-architecture.js";

const suite = makeSuite(mulberry32(42));
const quarantined = detectFlaky(mulberry32(1), suite, 100);
const RUNS = 10_000;
const gates = [
  { name: "every failure blocks", retries: 0, quarantined: new Set<number>() },
  { name: "retry a failing test once", retries: 1, quarantined: new Set<number>() },
  { name: `quarantine ${quarantined.size} seen flaky in 100 runs`, retries: 0, quarantined },
  { name: "quarantine + retry once", retries: 1, quarantined },
];
const rows = gates.map((g) => ({ name: g.name, ...evaluateGate(mulberry32(7), suite, g, RUNS) }));
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

const durations = testDurations(mulberry32(9));
const WORKERS = 8;
const ideal = durations.reduce((a, b) => a + b, 0) / WORKERS;
const shards = [
  ["round-robin by file order", roundRobin(durations, WORKERS)],
  ["least-loaded worker, file order", greedy(durations, WORKERS)],
] as const;
const sec = (ms: number) => `${(ms / 1_000).toFixed(1)} s`;

section("MODEL: 500 tests, 50 flaky at 2% (0.2% on average); 10,000 runs each with and without a real bug in one random test");
section("[1/3] How often a clean run goes red, and how often a real bug is caught");
table(
  ["gate", "clean runs red", "real bugs caught"],
  rows.map((r) => [r.name, pct(r.falseRedRate), pct(r.bugsCaught)]),
);
section(`[2/3] Sharding 500 tests with uneven durations over ${WORKERS} workers (perfect balance ${sec(ideal)})`);
table(
  ["assignment", "slowest worker", "over perfect"],
  shards.map(([name, load]) => [name, sec(Math.max(...load)), pct(Math.max(...load) / ideal - 1)]),
);
const races = RACE_GATES.map((g) => ({
  how: g.how,
  red: evaluateGate(mulberry32(7), suite, { retries: g.retries, quarantined: new Set() }, RUNS).falseRedRate,
  ...intermittentBug(g),
}));
const rate = `${100 * RACE_FAIL_RATE}%`;
section(`[3/3] A race that fails ${rate} of attempts lands in one test: how many runs until anyone hears of it`);
table(
  ["gate", "clean runs red", "race blocks the run", "race reported as a flake", "runs until heard of (mean)"],
  races.map((r) => [r.how, pct(r.red), pct(r.blocked), pct(r.reported), r.runsUntilHeard.toFixed(0)]),
);
const [none, retry, , both] = rows;
const [blocks, once, twice, onceReported] = races;
result([
  `flaky suite: ${pct(none!.falseRedRate)} of clean runs red; retry once ${pct(retry!.falseRedRate)}; quarantine + retry ${pct(both!.falseRedRate)} but catches ${pct(both!.bugsCaught)} of real bugs.`,
  `sharding: round-robin's slowest worker is ${pct(Math.max(...shards[0][1]) / ideal - 1)} over perfect balance, least-loaded ${pct(Math.max(...shards[1][1]) / ideal - 1)}.`,
  `race failing ${rate} of attempts: heard of in ${blocks!.runsUntilHeard.toFixed(0)} runs if every failure blocks, ${once!.runsUntilHeard.toFixed(0)} with one retry, ${twice!.runsUntilHeard.toFixed(0)} with two; reporting pass-on-retry keeps ${onceReported!.runsUntilHeard.toFixed(0)} runs at ${pct(onceReported!.red)} clean runs red, not ${pct(blocks!.red)}.`,
]);
