import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import {
  BASELINES,
  DETECTORS,
  DRIFT_PER_RUN,
  MACHINE_SPREAD,
  evaluate,
  evaluateBaseline,
  runsPerCheck,
} from "./performance-regression-and-budgets.js";

const TRIALS = 1_000;
const rows = DETECTORS.map((d) => ({
  name: d.name,
  caught: evaluate(mulberry32(42), d, TRIALS, 0.05),
  falseAlarm: evaluate(mulberry32(43), d, TRIALS, 0),
}));
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

section(`MODEL: a 1,000 ms benchmark with 4% noise and 5% slow outliers; 30 runs of history; ${TRIALS.toLocaleString("en-US")} trials each`);
section("[1/3] Detecting a 5% regression, and alarming on an unchanged build");
table(
  ["detector", "5% regression caught", "false alarms"],
  rows.map((r) => [r.name, pct(r.caught), pct(r.falseAlarm)]),
);
section("[2/3] What the numbers mean");
section("  One run cannot tell 5% from noise; a robust threshold keeps false alarms rare, and more runs buy back detection.");
const fleet = BASELINES.map((b) => ({
  how: b.how,
  runs: runsPerCheck(b),
  caught: evaluateBaseline(mulberry32(42), b, TRIALS, 0.05),
  falseAlarm: evaluateBaseline(mulberry32(43), b, TRIALS, 0),
}));
section(
  `[3/3] Where the baseline runs, on CI machines that differ by ${100 * MACHINE_SPREAD}% and drift up to ${100 * DRIFT_PER_RUN}% per run (median, MAD-based threshold)`,
);
table(
  ["baseline", "runs per check", "5% regression caught", "false alarms"],
  fleet.map((r) => [r.how, String(r.runs), pct(r.caught), pct(r.falseAlarm)]),
);
const [single, , five, fifteen] = rows;
const [stored15, stored45, after, interleaved, small] = fleet;
result([
  `single run: catches ${pct(single!.caught)} of 5% regressions with ${pct(single!.falseAlarm)} false alarms.`,
  `median + MAD: ${pct(five!.caught)} caught with 5 runs, ${pct(fifteen!.caught)} with 15, at ${pct(five!.falseAlarm)} and ${pct(fifteen!.falseAlarm)} false alarms.`,
  `CI fleet: a stored baseline gives ${pct(stored15!.falseAlarm)} false alarms with 15 runs and ${pct(stored45!.falseAlarm)} with 45; the same machine gives ${pct(after!.falseAlarm)} run after, ${pct(interleaved!.falseAlarm)} interleaved (${pct(interleaved!.caught)} caught), ${pct(small!.falseAlarm)} interleaved in 15 runs.`,
]);
