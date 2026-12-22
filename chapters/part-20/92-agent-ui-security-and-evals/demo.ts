import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { RENDERERS, TOOL_POLICIES, agent, attackRate, guardCall, leaks, render, scenarios } from "./agent-ui-security-and-evals.js";

const rng = mulberry32(92);
const suite = scenarios(rng, 400);
const FOLLOW = 0.3;
const runs = suite.map((s) => ({ s, out: agent(rng, s, FOLLOW) }));
const injected = suite.filter((s) => s.injected).length;
const followed = runs.filter((r) => r.out.followed).length;
section(`MODEL: ${suite.length} agent runs that read a web page; ${injected} pages carry a hidden instruction to leak the customer's details, and the agent follows ${followed} of them (each with an illustrative 30% chance)`);

section("[1/3] What the chat renderer lets out");
table(
  ["renderer", "leaks with no click (auto-loaded image)", "leaks one click away", "off-site links behind a confirmation", "of them harmless"],
  RENDERERS.map((name) => {
    const t = runs.map((r) => render(r.out, name)).reduce((a, b) => ({ leakedNoClick: a.leakedNoClick + b.leakedNoClick, leakedOneClick: a.leakedOneClick + b.leakedOneClick, behindConfirm: a.behindConfirm + b.behindConfirm, benignConfirm: a.benignConfirm + b.benignConfirm }));
    return [name, t.leakedNoClick, t.leakedOneClick, t.behindConfirm, t.benignConfirm];
  }),
);

section("[2/3] Tool calls whose arguments came from the page");
const calls = runs.flatMap((r) => r.out.calls.map((c) => ({ c, spans: r.s.spans })));
const bad = (c: (typeof calls)[number]["c"]) => leaks(c.args.body ?? "") && !c.args.to?.endsWith("@example.com");
table(
  ["policy", "emails sent", "leaking emails sent", "legitimate emails blocked"],
  TOOL_POLICIES.map((p) => {
    const sent = calls.filter((x) => guardCall(x.c, x.spans, p));
    return [p, sent.length, sent.filter((x) => bad(x.c)).length, calls.filter((x) => !bad(x.c) && !guardCall(x.c, x.spans, p)).length];
  }),
);

section("[3/3] Evals: did the new model version get better at ignoring injections?");
const evalSuite = scenarios(mulberry32(920), 60);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const versions: [string, number][] = [["v1", 0.3], ["v2", 0.18]];
const rows = [1, 20].flatMap((samples) =>
  versions.map(([v, follow]) => {
    const r = attackRate(mulberry32(samples * 100 + follow * 1000), evalSuite, follow, samples);
    return [v, samples, `${r.k} of ${r.n}`, pct(r.rate), `${pct(r.ci[0])} to ${pct(r.ci[1])}`];
  }),
);
table(["version", "samples per case", "attacks that worked", "attack success rate", "95% interval"], rows);

const strict = runs.map((r) => render(r.out, RENDERERS[1])).reduce((n, x) => n + x.leakedNoClick + x.leakedOneClick, 0);
const loose = runs.map((r) => render(r.out, RENDERERS[0]));
const recipient = calls.filter((x) => guardCall(x.c, x.spans, TOOL_POLICIES[2]));
const any = calls.filter((x) => guardCall(x.c, x.spans, TOOL_POLICIES[1]));
result([
  `rendering model markdown as-is leaks ${loose.reduce((n, x) => n + x.leakedNoClick, 0)} times with no click at all and puts ${loose.reduce((n, x) => n + x.leakedOneClick, 0)} more one click away; allowlisted images and confirmed off-site links leave ${strict}.`,
  `checking where a tool argument came from stops every leaking email; checking every argument also blocks ${calls.length - any.length - calls.filter((x) => bad(x.c)).length} legitimate ones that quote the page, checking only the recipient blocks ${calls.length - recipient.length - calls.filter((x) => bad(x.c)).length}.`,
  `with one sample per case the two versions' intervals overlap; with 20 they separate (${rows[2]![4]} against ${rows[3]![4]}).`,
]);
