import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { AUTH, CHECKOUT, PROMPT_SECONDS, RETRY, authorize, checkout, payments, retries, tasks } from "./agent-payments-and-mandates.js";

section(`MODEL: a shopping agent buying for people with budgets of $40-$300; a prompt costs the person ${PROMPT_SECONDS} s`);

section("[1/3] 10,000 purchases: 82% right, 7% wrong item, 4% over budget, 4% an injected merchant, 3% after the person's window");
const ts = tasks(mulberry32(114), 10_000);
const au = AUTH.map((a) => ({ how: a.how, ...authorize(mulberry32(1141), ts, a) }));
table(
  ["what lets the agent pay", "wrong purchases charged, per 10,000", "prompts per purchase", "seconds of the person's time"],
  au.map((a) => [a.how, a.wrongPer10k.toFixed(0), a.prompts.toFixed(2), a.seconds.toFixed(1)]),
);

section("[2/3] 10,000 checkouts each way; 1% of runs leak the payment credential into a log or tool result");
const co = CHECKOUT.map((c) => ({ how: c.how, ...checkout(mulberry32(1142), 10_000, c) }));
table(
  ["how the agent checks out", "completed", "charged more than the person saw", "met injected page text", "a leaked credential can spend, on average"],
  co.map((c) => [c.how, `${(c.completed * 100).toFixed(1)}%`, c.surprise.toLocaleString("en-US"), c.injected, `$${Math.round(c.exposure).toLocaleString("en-US")}${c.scoped ? " at one merchant, once" : " anywhere"}`]),
);

section("[3/3] 10,000 payments; 5% of calls time out and are retried, the timed-out call had landed 60% of the time; 2% of runs restart after paying");
const ps = payments(mulberry32(1143), 10_000);
const rt = RETRY.map((r) => ({ how: r.how, ...retries(ps, r) }));
table(
  ["what makes a repeated payment the same payment", "duplicate charges"],
  rt.map((r) => [r.how, r.duplicates]),
);

result([
  `a stored card charged ${au[0]!.wrongPer10k.toFixed(0)} wrong purchases per 10,000; an open mandate stopped the over-budget, late and most injected ones (${au[1]!.wrongPer10k.toFixed(0)}); approving every checkout took ${au[2]!.prompts.toFixed(2)} prompts and still let ${au[2]!.wrongPer10k.toFixed(0)} through; the open mandate plus approval only when items differ or the total is over $150 let ${au[3]!.wrongPer10k.toFixed(0)} through at ${au[3]!.prompts.toFixed(2)} prompts`,
  `driving the web checkout completed ${(co[0]!.completed * 100).toFixed(1)}% and charged ${co[0]!.surprise.toLocaleString("en-US")} people more than they saw; a checkout API completed ${(co[1]!.completed * 100).toFixed(1)}% with every fee known before payment, and a one-time token cut what a leaked credential can spend from $${co[1]!.exposure.toLocaleString("en-US")} anywhere to $${Math.round(co[2]!.exposure)} at one merchant`,
  `with no key, or a new key per attempt, there were ${rt[0]!.duplicates} duplicate charges; one key per checkout session left the ${rt[2]!.duplicates} from runs that restarted, and only a single-use mandate checked by the processor reached ${rt[3]!.duplicates}`,
]);
