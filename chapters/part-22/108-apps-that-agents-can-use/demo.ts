import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ACTIONS, ADMIT, DRIVE, EXPOSE, SCHEMA_TOKENS, admitting, drive, expose, tasks, traffic } from "./apps-that-agents-can-use.js";

section(`MODEL: a project-management app with ${ACTIONS} actions; agents complete tasks of 4-25 UI steps or 1-4 tool calls, retrying a failed step once`);

section("[1/3] 1,000 tasks, four ways for an agent to drive the app");
const ts = tasks(mulberry32(108), 1_000);
const ds = DRIVE.map((d) => ({ how: d.how, ...drive(mulberry32(1080), ts, d) }));
table(
  ["how the agent drives the app", "tasks completed", "steps per task", "tokens per task", "seconds per task"],
  ds.map((d) => [d.how, `${(d.done * 100).toFixed(1)}%`, d.steps.toFixed(1), Math.round(d.tokens).toLocaleString("en-US"), d.seconds.toFixed(1)]),
);

section("[2/3] 10,000 requests claiming to come from a known agent: 15% spoof its User-Agent, 5% replay a signed request it sent");
const tr = traffic(mulberry32(1081), 10_000);
const as = ADMIT.map((a) => ({ how: a.how, ...admitting(tr, a) }));
table(
  ["what the site checks", "spoofed or replayed requests let in", "real agent requests blocked"],
  as.map((a) => [a.how, `${a.letThrough} of ${a.of}`, `${a.blocked} of ${a.agents}`]),
);

section(`[3/3] Which actions the page declares as tools; each schema costs ${SCHEMA_TOKENS} tokens on every step; 20% of tasks need an action the user may not take, 10% an irreversible one`);
const es = EXPOSE.map((e) => ({ how: e.how, ...expose(mulberry32(1082), ts, e) }));
table(
  ["tools declared", "schema tokens per step", "wrong tool chosen, per 1,000 calls", "calls refused for permission, per 1,000 tasks", "irreversible actions run without asking, per 1,000 tasks"],
  es.map((e) => [e.how, e.schemaTokens.toLocaleString("en-US"), e.wrongPer1000.toFixed(1), e.refusedPer1000.toFixed(0), e.unaskedPer1000.toFixed(0)]),
);

result([
  `screenshot agents completed ${(ds[0]!.done * 100).toFixed(1)}% of tasks; accessibility-tree agents completed ${(ds[1]!.done * 100).toFixed(1)}% when 15% of controls had no name and ${(ds[2]!.done * 100).toFixed(1)}% when all did; declared tools completed ${(ds[3]!.done * 100).toFixed(1)}% in ${ds[3]!.steps.toFixed(1)} steps and ${ds[3]!.seconds.toFixed(1)} s instead of ${ds[0]!.steps.toFixed(1)} steps and ${ds[0]!.seconds.toFixed(1)} s`,
  `trusting the User-Agent let in all ${as[0]!.of} spoofed and replayed requests; published IP ranges let in ${as[1]!.letThrough} but blocked ${as[1]!.blocked} real ones; a signature over @authority valid 24 hours let in ${as[2]!.letThrough} replays, and one also covering @method and @path for 60 s let in ${as[3]!.letThrough}, blocking only the ${as[3]!.blocked} agents that do not sign`,
  `declaring every action cost ${es[0]!.schemaTokens.toLocaleString("en-US")} tokens a step and chose the wrong tool ${es[0]!.wrongPer1000.toFixed(1)} times per 1,000 calls; the user's allowed actions in this view cost ${es[2]!.schemaTokens.toLocaleString("en-US")} and ${es[2]!.wrongPer1000.toFixed(1)}; marking irreversible tools consequential cut actions run without asking from ${es[2]!.unaskedPer1000.toFixed(0)} to ${es[3]!.unaskedPer1000.toFixed(0)} per 1,000 tasks`,
]);
