import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { lttb, makeSeries, minMax, rangeKept, spikesKept, stride } from "./timeseries-downsampling-and-charts.js";

const N = 1_000_000;
const TARGET = 2_000;
const SPIKES = 20;
const SEEDS = 20;

const { ys, spikes } = makeSeries(mulberry32(61), N, SPIKES);
const methods = [
  ["every k-th point (stride)", stride],
  ["min and max per bucket", minMax],
  ["largest triangle three buckets (LTTB)", lttb],
] as const;

const rows = methods.map(([name, f]) => {
  const kept = f(ys, TARGET);
  let many = 0;
  for (let s = 0; s < SEEDS; s++) {
    const r = makeSeries(mulberry32(1_000 + s), 200_000, SPIKES);
    many += spikesKept(f(r.ys, TARGET), r.spikes);
  }
  return { name, drawn: kept.length, spikes: spikesKept(kept, spikes), range: rangeKept(ys, kept), many };
});

section(`MODEL: a ${N.toLocaleString("en-US")}-point random walk with ${SPIKES} one-point spikes, drawn as ${TARGET.toLocaleString("en-US")} points`);
section("[1/2] One series");
table(
  ["method", "points drawn", "spikes kept", "value range kept"],
  rows.map((r) => [r.name, r.drawn.toLocaleString("en-US"), `${r.spikes} of ${SPIKES}`, `${(r.range * 100).toFixed(1)}%`]),
);
section(`[2/2] ${SEEDS} more series of 200,000 points: spikes kept out of ${SEEDS * SPIKES}`);
table(
  ["method", "spikes kept"],
  rows.map((r) => [r.name, `${r.many} of ${SEEDS * SPIKES}`]),
);
const [st, , lt] = rows;
result([
  `${N.toLocaleString("en-US")} points to ${TARGET.toLocaleString("en-US")}: LTTB keeps ${lt!.spikes} of ${SPIKES} spikes, stride sampling ${st!.spikes}.`,
  `the chart draws ${TARGET.toLocaleString("en-US")} points instead of ${N.toLocaleString("en-US")}; across ${SEEDS} more series stride keeps ${st!.many} of ${SEEDS * SPIKES} spikes, LTTB ${lt!.many}.`,
]);
