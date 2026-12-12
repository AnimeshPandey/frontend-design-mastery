import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CANARY, CANARY_HOURS, GATE, JUDGE, ROLLOUT, SESSIONS_PER_HOUR, changes, evaluate, judge, outputs, releases, rollout } from "./releasing-prompt-and-model-changes.js";

section("MODEL: a support assistant whose prompt changes weekly; about 79% of evaluation examples pass, and each change moves the pass rate by -3, 0 or +3 points");

section("[1/3] 1,000 proposed prompt changes: 50% help, 30% hurt, 20% change nothing; each is evaluated on the same examples as the current prompt");
const cs = changes(mulberry32(113), 1_000);
const gs = GATE.map((g) => ({ how: g.how, ...evaluate(mulberry32(1130), cs, g) }));
table(
  ["how a change is judged", "harmful changes shipped", "helpful changes shipped", "judge calls per change"],
  gs.map((g) => [g.how, `${g.worseShipped} of ${g.worse}`, `${g.betterShipped} of ${g.better}`, g.judgeCalls]),
);

section("[2/3] An LLM judge grades 1,000 answers that people also graded; people failed 15% of them");
const hs = outputs(mulberry32(1131), 1_000);
const js = JUDGE.map((j) => ({ how: j.how, ...judge(mulberry32(1132), hs, j) }));
table(
  ["what the judge is given", "agrees with people", "Cohen's kappa", "answers people failed that the judge passed, per 100"],
  js.map((j) => [j.how, `${(j.agreement * 100).toFixed(1)}%`, j.kappa.toFixed(2), j.missedPer100.toFixed(1)]),
);

section(`[3/3] A year of 50 prompt releases and 4 model updates; some hurt one slice of 5-20% of ${SESSIONS_PER_HOUR.toLocaleString("en-US")} sessions an hour; evaluations catch 60% of those before release`);
const rs = releases(mulberry32(1133));
const ro = ROLLOUT.map((r) => ({ how: r.how, ...rollout(mulberry32(1134), rs, r) }));
table(
  ["how changes reach people", "changes that skipped evaluation", "harmful changes that reached people", "sessions hit by them", "median hours to roll back"],
  ro.map((r) => [r.how, r.skipped, r.reached, r.hit.toLocaleString("en-US"), r.medianHours]),
);

result([
  `looking at 10 examples shipped ${gs[0]!.worseShipped} of ${gs[0]!.worse} harmful changes; 400 examples shipped ${gs[2]!.worseShipped} and ${gs[2]!.betterShipped} of ${gs[2]!.better} helpful ones; requiring the paired interval above zero shipped ${gs[3]!.worseShipped} harmful change but only ${gs[3]!.betterShipped} helpful ones`,
  `a generic judge agreed with people ${(js[0]!.agreement * 100).toFixed(1)}% of the time with a kappa of ${js[0]!.kappa.toFixed(2)}, passing ${js[0]!.missedPer100.toFixed(1)} of every 100 failures; written criteria, labelled examples and one criterion per call raised kappa to ${js[3]!.kappa.toFixed(2)} and cut that to ${js[3]!.missedPer100.toFixed(1)}`,
  `editing in production on a moving model let ${ro[0]!.reached} harmful changes hit ${ro[0]!.hit.toLocaleString("en-US")} sessions; evaluating and pinning cut that to ${ro[1]!.reached} changes and ${ro[1]!.hit.toLocaleString("en-US")} sessions; a ${CANARY * 100}% canary for ${CANARY_HOURS} hours watching each slice rolled back in ${ro[3]!.medianHours} hours and hit ${ro[3]!.hit.toLocaleString("en-US")}`,
]);
