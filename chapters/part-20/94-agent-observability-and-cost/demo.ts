import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CONSUMERS, GUARDS, METHODS, PROVIDERS, attribute, call, counted, day, raw, spans, spend, trace, trueCost, trueTokens } from "./agent-observability-and-cost.js";

section("MODEL: a support agent on three model providers that each report token usage their own way; prices are illustrative");

section("[1/3] 3,000 model calls: what each way of counting reports");
const rng = mulberry32(94);
const calls = Array.from({ length: 3000 }, () => call(rng));
const pct = (got: number, want: number) => `${got >= want ? "+" : ""}${((100 * (got - want)) / want).toFixed(1)}%`;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const truth = sum(calls.map(trueCost));
const costErr = CONSUMERS.map((k) => pct(sum(calls.map((c) => counted(raw(c), c.provider, k).dollars)), truth));
table(
  ["consumer", ...PROVIDERS.map((p) => `tokens off, ${p}`), "cost off, all providers"],
  CONSUMERS.map((k, i) => [k, ...PROVIDERS.map((p) => {
    const cs = calls.filter((c) => c.provider === p);
    return pct(sum(cs.map((c) => counted(raw(c), p, k).tokens)), sum(cs.map(trueTokens)));
  }), costErr[i]!]),
);

section("[2/3] 300 traced runs: where did the time go?");
const traces = Array.from({ length: 300 }, (_, i) => spans(trace(mulberry32(9400 + i))));
const wall = (ss: ReturnType<typeof spans>) => ss[0]!.end - ss[0]!.start;
const totalWall = sum(traces.map(wall));
table(["method", "time attributed", "share of wall time"], METHODS.map((m) => {
  const t = sum(traces.map((ss) => sum([...attribute(ss, m).values()])));
  return [m, `${(t / 1000).toFixed(0)} s`, `${((100 * t) / totalWall).toFixed(0)}%`];
}));
const byWall = [...traces].sort((a, b) => wall(a) - wall(b));
const slow = byWall.slice(-15);
const share = (group: typeof traces) => {
  const m = new Map<string, number>();
  for (const ss of group) for (const [k, v] of attribute(ss, METHODS[2])) m.set(k, (m.get(k) ?? 0) + v);
  const all = sum([...m.values()]);
  return (k: string) => `${((100 * (m.get(k) ?? 0)) / all).toFixed(0)}%`;
};
const [allShare, slowShare] = [share(traces), share(slow)];
const labels = ["model", "tool searchOrders", "tool refundQuote", "tool getCustomer", "orchestration", "run overhead"];
table(["where the time went", "all runs", "slowest 5% of runs"], labels.map((k) => [k, allShare(k), slowShare(k)]));
const median = wall(byWall[150]!);
const p95 = wall(byWall[285]!);

section("[3/3] 400 users for a day, a budget of $5.00 each");
const users = day(mulberry32(940), 400);
const BUDGET = 5;
const rows = GUARDS.map((g) => {
  const rs = users.map((runs) => spend(runs, BUDGET, g));
  const over = rs.filter((r) => r.spent > BUDGET + 1e-9);
  return [g, `$${sum(rs.map((r) => r.spent)).toFixed(2)}`, over.length, `$${Math.max(0, ...rs.map((r) => r.spent - BUDGET)).toFixed(2)}`, sum(rs.map((r) => r.legitStopped)), sum(rs.map((r) => r.loopsStopped))];
});
const loops = sum(users.map((runs) => runs.filter((r) => r.loop).length));
table(["guard", "spent", "users over budget", "largest overrun", "normal runs refused or cut short", "loops stopped"], rows);

result([
  `adding input and output as each provider reports them is off by ${costErr[0]} in cost; adding every count is off by ${costErr[1]}; translating into AG-UI's accounting first, where cache and reasoning counts are parts of the totals, is exact.`,
  `adding up span durations claims more time than the runs took; splitting each moment among the work running accounts for exactly 100%. The median run takes ${(median / 1000).toFixed(1)} s and the 95th percentile ${(p95 / 1000).toFixed(1)} s, and in the slowest runs searchOrders takes ${slowShare("tool searchOrders")} of the time against ${allShare("tool searchOrders")} overall.`,
  `without a guard ${rows[0]![2]} users go over budget, by up to ${rows[0]![3]}; checking before each run still leaves ${rows[1]![2]}; reserving each call's worst case leaves none but cuts ${rows[2]![4]} normal runs short; also stopping a run that repeats a tool call ends ${rows[3]![5]} of ${loops} loops early, spends ${rows[3]![1]} instead of ${rows[0]![1]}, and cuts only ${rows[3]![4]}.`,
]);
