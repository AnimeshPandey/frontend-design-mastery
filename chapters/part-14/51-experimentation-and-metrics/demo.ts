import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { falsePositives, sampleRatioZ, srmFlagged } from "./experimentation-and-metrics.js";

const RUNS = 10_000;
const USERS = 1_000;
const fp = falsePositives(mulberry32(42), RUNS, USERS, 10);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const splits: Array<[number, number]> = [
  [5_050, 4_950],
  [5_100, 4_900],
  [5_200, 4_800],
];

section(`MODEL: ${RUNS.toLocaleString("en-US")} seeded A/A tests, ${USERS} users per arm, 10% conversion, two-sided α = 0.05`);
section("[1/3] Both arms identical: how often does the test say they differ?");
table(
  ["analysis", "false positives"],
  [
    ["one look at the end", pct(fp.oneLookRate)],
    ["peek 10 times, stop at first significant", pct(fp.peekingRate)],
  ],
);
section("[2/3] Sample ratio check on 10,000 users meant to split 50/50 (flag at p < 0.001)");
table(
  ["observed split", "z", "flagged"],
  splits.map(([a, b]) => [`${a / 100}/${b / 100}`, sampleRatioZ(a, b).toFixed(2), srmFlagged(a, b) ? "yes" : "no"]),
);
section("[3/3] What the numbers mean");
section("  Every extra look is another chance to be fooled, and a lopsided split means the experiment itself is broken.");
result([
  `A/A false positives: ${pct(fp.oneLookRate)} with one look, ${pct(fp.peekingRate)} peeking 10 times.`,
  `sample ratio: a 52/48 split of 10,000 users is z = ${sampleRatioZ(5_200, 4_800).toFixed(2)}, flagged; 50.5/49.5 is not.`,
]);
