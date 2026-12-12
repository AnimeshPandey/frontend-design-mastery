import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { POLICIES, TOOLS, approvals, argDeltas, eagerAction, roundTrip, runEvents, session } from "./tool-calls-and-human-in-the-loop.js";

const rng = mulberry32(89);
const runs = session(rng);
const calls = runs.flat();
const events = runs.map((c, i) => runEvents(rng, c, `run-${i + 1}`, rng.next() < 0.7));
const by = (risk: string) => calls.filter((c) => TOOLS[c.name]!.risk === risk).length;
section(`MODEL: a support agent's working day of ${runs.length} runs and ${calls.length} tool calls (${by("read")} read, ${by("reversible")} reversible, ${by("irreversible")} irreversible); ${calls.filter((c) => c.wrong).length} calls have wrong arguments`);

section("[1/3] Acting on arguments before TOOL_CALL_END");
const eager = calls.map((c) => ({ c, ...eagerAction(argDeltas(events[runs.findIndex((r) => r.includes(c))]!, c.id), c.name, c.args) }));
const wrongEarly = (risk?: string) => eager.filter((x) => x.acted && !x.correct && (!risk || TOOLS[x.c.name]!.risk === risk)).length;
table(
  ["executor", "calls run with truncated arguments", "irreversible ones"],
  [
    ["acts once every required field parses", `${wrongEarly()} of ${calls.length}`, `${wrongEarly("irreversible")} of ${by("irreversible")}`],
    ["acts on TOOL_CALL_END", `0 of ${calls.length}`, `0 of ${by("irreversible")}`],
  ],
);
const sample = eager.find((x) => x.c.name === "issueRefund" && !x.correct)!.c;
let shown = "";
const previews = argDeltas(events[runs.findIndex((r) => r.includes(sample))]!, sample.id).map((d) => (shown += d));
const firstAll = previews.find((p) => /"amount":[\d.]+/.test(p))!;
table(
  ["refund call", "text so far"],
  [
    ["first moment both orderId and amount parse", firstAll],
    ["after TOOL_CALL_END", JSON.stringify(sample.args)],
  ],
);

section("[2/3] Frontend tools: the answer crosses a run boundary");
const rt = roundTrip(events);
table(
  ["client", "what happens"],
  [
    ["waits for a TOOL_CALL_RESULT", `never comes for frontend tools: the spinner never stops on ${rt.runsWithPending} of ${runs.length} runs`],
    ["treats RUN_FINISHED as the end", `${rt.frontendCalls} frontend calls left unanswered; the next run's history has a dangling call, which many model APIs reject`],
    ["trusts pendingToolCallIds alone", `the list is absent on ${rt.listOmitted} runs with pending calls (omitted, or the run was interrupted): ${rt.trustListDangling} calls left unanswered`],
    ["derives pending calls from the stream", `answers all ${rt.frontendCalls}, executed or declined, in the next run's messages; ${rt.interrupts} approval interrupts answered by resume entries`],
  ],
);

section("[3/3] Who approves what");
const rows = Object.entries(POLICIES).map(([name, ask]) => {
  const a = approvals(calls, ask);
  return [name, a.prompts, a.unconsented, a.prompts ? `${Math.round(a.lastRead * 100)}%` : "-", `${a.expectedThrough.toFixed(1)} of ${a.wrongIrreversible}`];
});
table(["policy", "prompts", "irreversible calls without consent", "chance the last prompt is read", "wrong irreversible calls that get through"], rows);
const all = approvals(calls, POLICIES["ask for every call"]!);
const risk = approvals(calls, POLICIES["ask by risk"]!);
const none = approvals(calls, POLICIES["ask for none"]!);

result([
  `acting once the required fields parse runs ${wrongEarly()} of ${calls.length} calls with truncated arguments, including ${wrongEarly("irreversible")} of ${by("irreversible")} irreversible ones; acting on TOOL_CALL_END runs none.`,
  `frontend tool results never arrive in the stream: a client that waits hangs on ${rt.runsWithPending} runs, and one that trusts pendingToolCallIds alone leaves ${rt.trustListDangling} calls unanswered; deriving pending calls from the stream answers all ${rt.frontendCalls}.`,
  `asking only for irreversible calls shows ${risk.prompts} prompts instead of ${all.prompts}; with an illustrative attention model, ${risk.expectedThrough.toFixed(1)} of ${risk.wrongIrreversible} wrong irreversible calls get through, against ${all.expectedThrough.toFixed(1)} when asking for every call and all ${none.wrongIrreversible} when asking for none.`,
]);
