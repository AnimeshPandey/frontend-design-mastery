import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECTORS, evaluate } from "./performance-regression-and-budgets.js";

const TRIALS = 1_000;
const rows = DETECTORS.map((d) => ({
  name: d.name,
  caught: evaluate(mulberry32(42), d, TRIALS, 0.05),
  falseAlarm: evaluate(mulberry32(43), d, TRIALS, 0),
}));
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

section(`MODEL: a 1,000 ms benchmark with 4% noise and 5% slow outliers; 30 runs of history; ${TRIALS.toLocaleString("en-US")} trials each`);
section("[1/2] Detecting a 5% regression, and alarming on an unchanged build");
table(
  ["detector", "5% regression caught", "false alarms"],
  rows.map((r) => [r.name, pct(r.caught), pct(r.falseAlarm)]),
);
section("[2/2] What the numbers mean");
section("  One run cannot tell 5% from noise; a robust threshold keeps false alarms rare, and more runs buy back detection.");
const [single, , five, fifteen] = rows;
result([
  `single run: catches ${pct(single!.caught)} of 5% regressions with ${pct(single!.falseAlarm)} false alarms.`,
  `median + MAD: ${pct(five!.caught)} caught with 5 runs, ${pct(fifteen!.caught)} with 15, at ${pct(five!.falseAlarm)} and ${pct(fifteen!.falseAlarm)} false alarms.`,
]);
