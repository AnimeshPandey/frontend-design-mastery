import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DEFENSES, HYGIENE, POLICIES, attempts, defend, hygiene, payloads, policy, tasks } from "./agentic-browsers-on-your-site.js";

section("MODEL: a marketplace with user posts and messaging, visited by people and by AI agents acting in their browsers");

const RATES = [0.112, 0.014];
section("[1/3] 100 posts carry planted instructions; agents read them, and follow them at a published rate of 11.2% or 1.4%");
const ps = payloads(mulberry32(138), 100);
const hy = HYGIENE.map((h) => ({ how: h.how, ...hygiene(ps, h, RATES) }));
table(
  ["what the site does with user content", "agent reads of planted instructions a month", "hijacks at 11.2%", "hijacks at 1.4%", "honest posts held for review"],
  hy.map((r) => [r.how, String(r.reads), String(r.hijacks[0]), String(r.hijacks[1]), String(r.held)]),
);

section("[2/3] 5,000 hijacked agents a month arrive at your site carrying the user's session");
const as = attempts(mulberry32(1381), 5_000);
const df = DEFENSES.map((d) => ({ how: d.how, ...defend(as, d) }));
table(
  ["site defense", "data reads", "purchases, messages and email changes done", "money lost ($)", "step-ups per genuine user a month"],
  df.map((r) => [r.how, String(r.reads), String(r.harmful), String(r.lost), String(r.prompts)]),
);

section("[3/3] 50,000 tasks people delegate to agents each month, plus the same 5,000 hijacked agents");
const ts = tasks(mulberry32(1382), 50_000);
const po = POLICIES.map((p) => ({ how: p.how, ...policy(ts, as, p) }));
table(
  ["policy toward agents", "delegated tasks completed", "harmful actions done"],
  po.map((r) => [r.how, String(r.done), String(r.harmful)]),
);

result([
  `rendering posts as written gave agents ${hy[0]!.reads} reads of planted instructions and ${hy[0]!.hijacks[0]} hijacks at 11.2%; stripping hidden text cut reads to ${hy[1]!.reads}; reports to ${hy[2]!.reads}; a scanner to ${hy[3]!.reads}, ${hy[3]!.hijacks[0]} hijacks at 11.2% and ${hy[3]!.hijacks[1]} at 1.4%, holding ${hy[3]!.held} honest posts`,
  `with nothing but the session, hijacked agents did ${df[0]!.harmful} harmful actions and spent $${df[0]!.lost}; an in-page dialog changed nothing (${df[1]!.harmful}); step-up on every action cut it to ${df[2]!.harmful} and $${df[2]!.lost} for ${df[2]!.prompts} prompts per user a month; risk-based step-up ${df[3]!.harmful} and $${df[3]!.lost} for ${df[3]!.prompts}; ${df[3]!.reads} data reads went through under every defense`,
  `allowing every agent completed ${po[0]!.done} delegated tasks with ${po[0]!.harmful} harmful actions; blocking detected automation lost ${po[0]!.done - po[1]!.done} tasks and still allowed ${po[1]!.harmful}; risk-based step-up completed ${po[2]!.done} with ${po[2]!.harmful} harmful; adding the block on top ${po[3]!.done} and ${po[3]!.harmful}`,
]);
