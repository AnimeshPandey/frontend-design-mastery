import { result, section, table } from "../../../lib/demo-format.js";
import { LOOPS, runLoop, summarise, traffic } from "./agent-loop-on-a-server.js";

section("MODEL: 1,000 requests to a server that runs an agent loop, with an invented mix of trouble");

const runs = traffic(158, 1_000);
const rows = LOOPS.map((l) => ({ how: l.how, ...summarise(runs, l.limits) }));

section("[1/2] What each loop does with the same traffic");
table(
  ["loop", "answered (of those who stayed)", "runs that never end", "input tokens (millions)", "spent after the user left (millions)", "longest run (s)"],
  rows.map((r) => [r.how, `${r.answered} of ${r.present}`, String(r.runaway), (r.inputTokens / 1e6).toFixed(2), (r.afterLeaving / 1e6).toFixed(2), r.longestSeconds.toFixed(0)]),
);

section("[2/2] One run where the model keeps repeating a call");
table(
  ["loop", "stopped by", "model calls", "input tokens"],
  LOOPS.map((l) => {
    const t = runLoop({ kind: "loops", needed: 1 }, l.limits);
    return [l.how, t.reason, String(t.steps), String(t.inputTokens)];
  }),
);

const [bare, , guarded] = rows;
result([
  `A bare loop answered ${bare!.answered} of ${bare!.present} and left ${bare!.runaway} runs that never end.`,
  `With all the guards it answered ${guarded!.answered}, used ${(100 - (guarded!.inputTokens / bare!.inputTokens) * 100).toFixed(0)}% fewer input tokens and started no model call after a user left.`,
]);
