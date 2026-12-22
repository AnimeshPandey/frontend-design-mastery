import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { EVAL_US, FRAME_MS, STORES, THREADS, dependents, discoveryOrder, edits, reach, sheet, storage, timing } from "./formula-engines-and-incremental-recalculation.js";

section("MODEL: a 2,000 x 50 sheet (100,000 cells): 10 input columns, 40 formula columns, subtotals every 50 rows, 20 assumption cells, summary rows over long ranges");

const s = sheet(mulberry32(101));
const down = dependents(s);
const es = edits(mulberry32(1010), s, 1000);
const volatileReach = reach(down, s.volatile);
const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * p)]!;
const reached = es.map((e) => reach(down, [e]));
const dirty = reached.map((r) => r.length);
const found = es.map((e) => discoveryOrder(s, down, e));
const withVolatile = reached.map((r) => new Set([...r, ...s.volatile, ...volatileReach]).size);
const all = s.formulas.length;

section(`[1/3] Formula cells evaluated per edit, over 1,000 edits (${es.filter((e) => s.assumptions.includes(e)).length} to assumption cells), at ${EVAL_US} µs per evaluation`);
const fmt = (n: number) => Math.round(n).toString();
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const zero = es.map(() => 0);
const strat: [string, number[], number[]][] = [
  ["recalculate every formula", es.map(() => all), zero],
  ["evaluate dirty cells once, in the order found", found.map((f) => f.evals), found.map((f) => f.wrong)],
  ["mark dirty, evaluate in topological order", dirty, zero],
  ["the same, with 200 volatile cells", withVolatile, zero],
];
table(
  ["strategy", "evaluations, average", "95th percentile", "time, 95th percentile", "cells left with a wrong value, average"],
  strat.map(([name, xs, wrong]) => [name, fmt(avg(xs)), fmt(pct(xs, 0.95)), `${((pct(xs, 0.95) * EVAL_US) / 1000).toFixed(1)} ms`, avg(wrong).toFixed(1)]),
);

section("[2/3] Where the calculation runs: the same 1,000 edits");
const th = THREADS.map((how) => {
  const t = dirty.map((d) => timing(d, all, how));
  return { how, blocked: pct(t.map((x) => x.blockedMs), 0.95), visible: pct(t.map((x) => x.visibleMs), 0.95), frames: t.filter((x) => x.blockedMs > FRAME_MS).length };
});
table(["where", "input blocked, 95th percentile", "results on screen, 95th percentile", "edits that block a frame"], th.map((t) => [t.how, `${t.blocked.toFixed(1)} ms`, `${t.visible.toFixed(1)} ms`, t.frames]));

const rangeCount = s.formulas.reduce((n, f) => n + s.ranges[f]!.length, 0);
section(`[3/3] Storing range references: ${rangeCount.toLocaleString("en-US")} ranges, including 400 summary ranges of 100 rows or more`);
const changed = es.slice(0, 100).flatMap((e, i) => [e, ...reached[i]!]);
const st = STORES.map((how) => ({ how, ...storage(s, changed, how) }));
table(["store", "dependency entries", "range checks per edit, cascade included"], st.map((x) => [x.how, x.entries, Math.round(x.checks / 100)]));

result([
  `recalculating all ${all} formulas costs ${((all * EVAL_US) / 1000).toFixed(0)} ms per edit; dirty cells in topological order evaluate ${fmt(avg(dirty))} on average and ${fmt(pct(dirty, 0.95))} at the 95th percentile`,
  `evaluating dirty cells once in the order they were found left ${avg(found.map((f) => f.wrong)).toFixed(1)} cells per edit with a wrong value; 200 volatile cells add ${fmt(avg(withVolatile) - avg(dirty))} evaluations to the average edit`,
  `on the main thread ${th[1]!.frames} of 1000 edits blocked a frame; a calculation worker kept input free (${th[2]!.blocked.toFixed(1)} ms) with results after ${th[2]!.visible.toFixed(1)} ms at the 95th percentile, ${th[3]!.visible.toFixed(1)} ms when twice as fast`,
  `expanding ranges stores ${st[0]!.entries} dependency entries; range nodes store ${st[1]!.entries} and, indexed by column, check ${Math.round(st[2]!.checks / 100)} ranges per edit instead of ${Math.round(st[1]!.checks / 100)}`,
]);
