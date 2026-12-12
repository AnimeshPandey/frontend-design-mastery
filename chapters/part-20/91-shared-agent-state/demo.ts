import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { STRATEGIES, cadence, episode, halfApplied, play } from "./shared-agent-state.js";

const rng = mulberry32(91);
const eps = Array.from({ length: 300 }, (_, n) => episode(rng, n));
const agentOps = eps.reduce((n, e) => n + e.events.filter((x) => x.who === "agent").length, 0);
const userEdits = eps.reduce((n, e) => n + e.events.filter((x) => x.who === "user").length, 0);
section(`MODEL: ${eps.length} agent runs on a shared task plan; the agent sends ${agentOps} changes while the user makes ${userEdits} edits of their own during the runs`);

section("[1/3] The user edits while the agent is running");
const sum = (s: (typeof STRATEGIES)[number]) =>
  eps.map((e) => play(e, s)).reduce((a, b) => ({ wrongTask: a.wrongTask + b.wrongTask, overwritten: a.overwritten + b.overwritten, rejected: a.rejected + b.rejected, lost: a.lost + b.lost }), { wrongTask: 0, overwritten: 0, rejected: 0, lost: 0 });
const rows = STRATEGIES.map((s) => [s, sum(s)] as const);
table(
  ["client", "agent writes on the wrong task", "user edits silently overwritten", "agent changes rejected (warned, kept)", "user edits lost"],
  rows.map(([s, t]) => [s, t.wrongTask, t.overwritten, t.rejected, t.lost]),
);

section("[2/3] A patch that fails halfway: moving budget to a task the user deleted");
const half = (atomic: boolean) => eps.map((e) => halfApplied(e, atomic)).reduce((a, b) => ({ failed: a.failed + b.failed, drift: a.drift + b.drift }), { failed: 0, drift: 0 });
const [na, at] = [half(false), half(true)];
table(
  ["applier", "failed budget moves", "budget created or destroyed"],
  [
    ["op by op, keeping what applied", na.failed, `$${na.drift.toLocaleString("en-US")}`],
    ["atomic: all or nothing, warn and keep", at.failed, `$${at.drift}`],
  ],
);

section("[3/3] Snapshots or deltas: one long run of 300 agent changes on a 40-task plan");
const long = episode(mulberry32(9100), 0, [40, 40], [300, 300], [0, 0]);
const options: [string, number][] = [["a snapshot after every change", 1], ["deltas only", 0], ["deltas, and a snapshot every 25", 25]];
const c = options.map(([name, every]) => [name, cadence(long, every)] as const);
table(
  ["what the agent sends", "bytes", "changes a diverged client waits for a snapshot"],
  c.map(([name, x]) => [name, x.bytes.toLocaleString("en-US"), x.worstWait]),
);

const pos = rows[0]![1];
const guard = rows[1]![1];
const snap = rows[2]![1];
const key = rows[3]![1];
result([
  `applying the agent's positional patches while the user edits puts ${pos.wrongTask} writes on the wrong task and silently overwrites ${pos.overwritten} user edits; test ops turn those into ${guard.rejected} rejected changes, and keying state by id cuts rejections to ${key.rejected}, all of them real conflicts; adopting the agent's snapshot at the end loses ${snap.lost} user edits.`,
  `a non-atomic applier creates or destroys $${na.drift.toLocaleString("en-US")} of budget across ${na.failed} failed moves; an atomic one keeps the total.`,
  `snapshots after every change send ${c[0]![1].bytes.toLocaleString("en-US")} bytes, deltas ${c[1]![1].bytes.toLocaleString("en-US")}; a snapshot every 25 changes costs ${c[2]![1].bytes.toLocaleString("en-US")} and bounds how long a client that missed a delta stays wrong.`,
]);
