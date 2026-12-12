import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { assignmentReport, rollout, type Ramp } from "./feature-flags-and-rollouts.js";

const USERS = 100_000;
const users = Array.from({ length: USERS }, (_, i) => `user-${i}`);
const arms = [
  { name: "control", weight: 50 },
  { name: "new-checkout", weight: 25 },
  { name: "new-checkout-v2", weight: 25 },
];
const EVALS = 1_000;
const report = assignmentReport(users, "checkout-test", arms, EVALS, mulberry32(42));
const worst = Math.max(...report.shares.map((s) => Math.abs(s.actual - s.target)));

const gate: Ramp = { stages: [1, 10, 50, 100], usersPerStageCheck: 500, baselineErrorRate: 0.005, gate: 0.01 };
const BAD = 0.05;
const bigBang = rollout(users, "new-build", { ...gate, stages: [100] }, BAD, mulberry32(7));
const ramped = rollout(users, "new-build", gate, BAD, mulberry32(7));
const good = rollout(users, "new-build", gate, 0.005, mulberry32(7));

section(`MODEL: ${USERS.toLocaleString("en-US")} users, flags evaluated by a stable hash of flag key and user id`);
section("[1/3] A 50/25/25 experiment");
table(
  ["arm", "target %", "actual %"],
  report.shares.map((s) => [s.arm, s.target.toFixed(1), s.actual.toFixed(2)]),
);
section(`  Variant changes across ${EVALS} evaluations of 1,000 users (${(999 * 1000).toLocaleString("en-US")} re-checks): stable hash ${report.hashFlips}, random per evaluation ${report.randomFlips.toLocaleString("en-US")}.`);
section(`[2/3] Shipping a build with a ${BAD * 100}% error rate (baseline ${gate.baselineErrorRate * 100}%)`);
table(
  ["rollout", "users exposed", "halted at"],
  [
    ["100% at once", bigBang.exposed, bigBang.haltedAt === null ? "never" : `${bigBang.haltedAt}%`],
    ["1 → 10 → 50 → 100% with error gate", ramped.exposed, ramped.haltedAt === null ? "never" : `${ramped.haltedAt}%`],
    ["same ramp, healthy build", good.exposed, good.haltedAt === null ? "never" : `${good.haltedAt}%`],
  ],
);
section("[3/3] What the numbers mean");
section("  Hash the user, not the request, and ramp behind a gate: bad builds meet 1% of users, not all of them.");
result([
  `buckets: every arm within ${worst.toFixed(2)} points of target; ${report.hashFlips} variant flips over ${EVALS} evaluations.`,
  `bad build: ${ramped.exposed} users exposed with a gated ramp against ${bigBang.exposed} at once.`,
]);
