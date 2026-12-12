import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, CONVENTION, FLAKY, FOLLOWS_WRITTEN, TESTS, checks, convention, conventions, flaky, tasks, testRuns } from "./codebases-agents-can-change.js";

section("MODEL: a large frontend monorepo where coding agents now open a third of the pull requests");

section("[1/3] 10,000 agent tasks; first drafts have type errors (30%), logic bugs (20%, 70% covered by a related test), style slips (25%) and boundary breaks (10%)");
const ck = CHECKS.map((c) => ({ how: c.how, ...checks(tasks(mulberry32(119), 10_000), c) }));
table(
  ["what the agent can run before it opens the PR", "type errors in the PR, per 1,000", "logic bugs in the PR", "style and boundary breaks", "minutes of checks per task"],
  ck.map((r) => [r.how, r.typeErrors.toFixed(0), r.logic.toFixed(0), r.other.toFixed(0), r.minutes.toFixed(1)]),
);

section(`[2/3] the same tasks run ${TESTS} related tests; 16% of tests are flaky (1.5% of all runs flake); 14% of tasks have a real bug and 2% a race that fails half the time`);
const rs = testRuns(mulberry32(1191), 10_000);
const fl = FLAKY.map((f) => ({ how: f.how, ...flaky(rs, f) }));
table(
  ["what a red test means to the agent", "tasks that chased a flaky failure, per 1,000", "real failures hidden, per 1,000", "test runs per task"],
  fl.map((r) => [r.how, r.chased.toFixed(0), r.hidden.toFixed(1), r.runs.toFixed(1)]),
);

section(`[3/3] 10,000 changes, each touching 3 of 40 conventions; half the conventions are mid-migration; the agent follows a written rule ${FOLLOWS_WRITTEN * 100}% of the time`);
const cs = conventions(mulberry32(1192));
const cv = CONVENTION.map((p) => ({ how: p.how, ...convention(mulberry32(1193), cs, 10_000, p) }));
table(
  ["how conventions reach the agent", "convention breaks reaching review, per 1,000 changes", "lint errors the agent fixed itself"],
  cv.map((r) => [r.how, r.review.toFixed(0), r.lintFixes.toFixed(0)]),
);

result([
  `with nothing to run, PRs carried ${ck[0]!.typeErrors.toFixed(0)} type errors and ${ck[0]!.logic.toFixed(0)} logic bugs per 1,000 tasks; an 18 minute suite behind a 10 minute limit changed nothing and cost ${ck[1]!.minutes.toFixed(0)} minutes; 40 second changed-file checks left 0 type errors and ${ck[2]!.logic.toFixed(0)} logic bugs, and boundary rules cut style and boundary breaks from ${ck[2]!.other.toFixed(0)} to ${ck[3]!.other.toFixed(0)}`,
  `treating every red test as real sent ${fl[0]!.chased.toFixed(0)} tasks per 1,000 after a flaky failure; re-running once cut that to ${fl[1]!.chased.toFixed(0)} but hid ${fl[1]!.hidden.toFixed(1)} real failures against ${fl[0]!.hidden.toFixed(1)}; quarantine alone hid ${fl[2]!.hidden.toFixed(1)}, real bugs caught only by quarantined tests; blocking a quarantined test that fails 3 runs in a row chased ${fl[3]!.chased.toFixed(0)} and hid ${fl[3]!.hidden.toFixed(1)}`,
  `copying nearby code sent ${cv[0]!.review.toFixed(0)} convention breaks per 1,000 changes to review; AGENTS.md cut that to ${cv[1]!.review.toFixed(0)}; lint rules the agent runs left ${cv[2]!.review.toFixed(0)}, and finishing the migrations with codemods cut the agent's lint fixes from ${cv[2]!.lintFixes.toFixed(0)} to ${cv[3]!.lintFixes.toFixed(0)}`,
]);
