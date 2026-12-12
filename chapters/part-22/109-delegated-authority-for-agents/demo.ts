import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ASK, CHAIN, EXCHANGE_MS, SCOPES, TOKENS, agentTasks, ask, chain, chains, runs, token } from "./delegated-authority-for-agents.js";

section(`MODEL: an assistant agent acting for users across ${new Set(SCOPES.map((s) => s.slice(0, s.indexOf(".")))).size} APIs with ${SCOPES.length} scopes; each task needs 1-2 of them`);

section("[1/3] 10,000 agent runs; 8% meet a prompt injection asking for any scope, half of them for another user's data; 2% leak their token into a log");
const rs = runs(mulberry32(109), 10_000);
const ts = TOKENS.map((t) => ({ how: t.how, ...token(rs, t) }));
table(
  ["what the agent calls APIs with", "injected actions that ran", "of them on another user's data", "a leaked token works for (API-minutes)", "the audit log names"],
  ts.map((t) => [t.how, `${t.ran} of ${t.injections}`, t.otherUsers, Math.round(t.apiMinutes).toLocaleString("en-US"), t.audit]),
);

section("[2/3] 1,000 tasks of 2-15 actions: 70% reads, 25% writes, 5% consequential; 8% of tasks contain one bad action");
const ak = agentTasks(mulberry32(1090), 1_000);
const as = ASK.map((a) => ({ how: a.how, ...ask(mulberry32(1091), ak, a) }));
table(
  ["when the agent asks the person", "prompts per task", "bad actions that ran, per 1,000 tasks", "of them irreversible", "seconds per task answering"],
  as.map((a) => [a.how, a.prompts.toFixed(2), a.ranPer1000.toFixed(0), a.irreversiblePer1000.toFixed(0), a.seconds.toFixed(1)]),
);

section(`[3/3] 1,000 chains of 2-5 agents and services; 4% of hops ask for more scope, 3% bring in an agent the user did not allow; ${EXCHANGE_MS} ms per exchange`);
const cs = chains(mulberry32(1092), 1_000);
const ch = CHAIN.map((p) => ({ how: p.how, ...chain(cs, p) }));
table(
  ["how authority passes down the chain", "chains where a service got more than it needed", "chains with an agent the user did not allow", "tokens that work at another service", "ms added per chain"],
  ch.map((c) => [c.how, c.grew, c.disallowed, c.replayable.toLocaleString("en-US"), c.ms.toFixed(1)]),
);

result([
  `with the user's own token ${ts[0]!.ran} of ${ts[0]!.injections} injected actions ran and the log named only the user; a service account ran all ${ts[1]!.ran}, ${ts[1]!.otherUsers} on other users' data; an exchanged token for the task ran ${ts[2]!.ran}, and binding it to the agent's key made a leaked token worth ${ts[3]!.apiMinutes} API-minutes instead of ${ts[0]!.apiMinutes.toLocaleString("en-US")}`,
  `asking before every write took ${as[1]!.prompts.toFixed(2)} prompts a task and still let ${as[1]!.irreversiblePer1000.toFixed(0)} irreversible bad actions per 1,000 tasks run; asking only before consequential actions, showing what will happen, took ${as[3]!.prompts.toFixed(2)} prompts and let ${as[3]!.irreversiblePer1000.toFixed(0)} run`,
  `passing the user's token along left ${ch[0]!.replayable.toLocaleString("en-US")} tokens usable at other services; exchanging at every hop cost ${ch[1]!.ms.toFixed(1)} ms a chain, and only a server that narrows scope and checks who may act stopped all ${ch[1]!.grew} widened chains and ${ch[2]!.disallowed} with an agent the user did not allow`,
]);
