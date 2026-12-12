import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ACTIONS, POLICIES, STRATEGIES, Store, chain, check, checkLatency, readMix, revocations, revoke, screen, workspace } from "./authorization-in-the-ui.js";

section("MODEL: a document workspace (120 people, 12 groups, 300 nested folders, 2,000 documents) whose sharing is relationship tuples, as in Zanzibar");

section("[1/3] One folder screen: 50 documents with View, Edit, Share and Delete buttons, for each of 120 people");
const ws = workspace(mulberry32(96));
const folder = ws.docs[0]!.folder;
const docs = ws.docs.filter((d) => d.folder === folder).slice(0, 50);
const costs = STRATEGIES.map((s) => ws.users.map((u) => screen(ws, docs, u, s)));
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
table(
  ["strategy", "requests", "time to decide", "tuple reads on the server", "buttons shown but denied", "buttons hidden but allowed"],
  STRATEGIES.map((s, i) => {
    const c = costs[i]!;
    return [s, avg(c.map((x) => x.requests)).toFixed(0), `${avg(c.map((x) => x.ms)).toFixed(0)} ms`, avg(c.map((x) => x.reads)).toFixed(0), avg(c.map((x) => x.shownDenied)).toFixed(1), avg(c.map((x) => x.hiddenAllowed)).toFixed(1)];
  }),
);

section("[2/3] 400 revocations: someone loses access while the document is open, then the owner adds new content");
const rs = revocations(mulberry32(960), 400);
const mix = readMix(mulberry32(961), 10_000);
const outcomes = POLICIES.map((p) => rs.map((r) => revoke(r, p)));
const p95 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.95)]!;
const editors = rs.map((r, i) => (r.editing ? i : -1)).filter((i) => i >= 0);
table(
  ["policy", "controls still shown, average", "95th percentile", "typing lost by editors", "new content leaked", "check latency, typical day"],
  POLICIES.map((p, i) => {
    const o = outcomes[i]!;
    const stale = o.map((x) => x.staleMs / 1000);
    return [p.name, `${avg(stale).toFixed(1)} s`, `${p95(stale).toFixed(1)} s`, `${avg(editors.map((e) => o[e]!.lostMs / 1000)).toFixed(1)} s`, `${o.filter((x) => x.leaked).length} of 400`, `${avg(mix.map((m) => checkLatency(p, m.age, m.lag))).toFixed(1)} ms`];
  }),
);

section("[3/3] What one check costs as folders nest: View on a document shared only at the top folder, through two nested groups");
const depths = [1, 2, 4, 8];
const rows = depths.map((d) => {
  const c = chain(d, 50);
  const single = new Store(c.tuples);
  check(single, c.docs[0]!, "viewer", "user:ana");
  const separate = new Store(c.tuples);
  const batched = new Store(c.tuples);
  const memo = new Map<string, boolean>();
  for (const doc of c.docs)
    for (const rel of Object.values(ACTIONS)) {
      check(separate, doc, rel, "user:ana");
      check(batched, doc, rel, "user:ana", memo);
    }
  return [d, single.reads, separate.reads, batched.reads];
});
table(["folder depth", "reads for one check", "reads for 200 separate checks", "reads for one batch of 200"], rows);

const [bundle, perButton, batch] = costs.map((c) => c);
result([
  `bundled roles guess ${avg(bundle!.map((x) => x.shownDenied + x.hiddenAllowed)).toFixed(1)} of 200 buttons wrong per screen; one check per button is right but takes ${avg(perButton!.map((x) => x.ms)).toFixed(0)} ms over 200 requests, one batch ${avg(batch!.map((x) => x.ms)).toFixed(0)} ms`,
  `after a revocation a 5-minute decision cache leaves controls up for ${avg(outcomes[0]!.map((x) => x.staleMs / 1000)).toFixed(1)} s on average, a pushed revocation ${avg(outcomes[2]!.map((x) => x.staleMs / 1000)).toFixed(1)} s`,
  `checks on any replica leak new content in ${outcomes[2]!.filter((x) => x.leaked).length} of 400 revocations; a consistency token leaks none and averages ${avg(mix.map((m) => checkLatency(POLICIES[3], m.age, m.lag))).toFixed(1)} ms against ${checkLatency(POLICIES[4], 0, 0)} ms on the leader`,
  `at depth 8 one check reads ${rows[3]![1]} tuples; a batch that shares results reads ${rows[3]![3]} for 200 checks instead of ${rows[3]![2]}`,
]);
