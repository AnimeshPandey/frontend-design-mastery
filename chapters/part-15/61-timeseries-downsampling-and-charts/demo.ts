import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CHART_HEIGHT, CHART_WIDTH, PIXEL_METHODS, lttb, makeSeries, minMax, pixelError, rangeKept, spikesKept, stride } from "./timeseries-downsampling-and-charts.js";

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
section("[1/3] One series");
table(
  ["method", "points drawn", "spikes kept", "value range kept"],
  rows.map((r) => [r.name, r.drawn.toLocaleString("en-US"), `${r.spikes} of ${SPIKES}`, `${(r.range * 100).toFixed(1)}%`]),
);
section(`[2/3] ${SEEDS} more series of 200,000 points: spikes kept out of ${SEEDS * SPIKES}`);
table(
  ["method", "spikes kept"],
  rows.map((r) => [r.name, `${r.many} of ${SEEDS * SPIKES}`]),
);
const px = pixelError(ys, CHART_WIDTH, CHART_HEIGHT);
const fmt = (n: number) => n.toLocaleString("en-US");
section(`[3/3] The same series as a one-pixel line on a ${fmt(CHART_WIDTH)} × ${CHART_HEIGHT} chart: pixels that differ from drawing every point (${fmt(px.linePixels)} line pixels)`);
table(
  ["method", "points drawn", "line pixels missing", "extra pixels", "pixels wrong"],
  px.methods.map((r, i) => [PIXEL_METHODS[i]!.how, fmt(r.points), fmt(r.missing), fmt(r.extra), `${r.wrongPct.toFixed(1)}%`]),
);
const [st, , lt] = rows;
const [pSt, pLt, pMm, pLt4, pM4] = px.methods;
result([
  `${N.toLocaleString("en-US")} points to ${TARGET.toLocaleString("en-US")}: LTTB keeps ${lt!.spikes} of ${SPIKES} spikes, stride sampling ${st!.spikes}.`,
  `the chart draws ${TARGET.toLocaleString("en-US")} points instead of ${N.toLocaleString("en-US")}; across ${SEEDS} more series stride keeps ${st!.many} of ${SEEDS * SPIKES} spikes, LTTB ${lt!.many}.`,
  `on a ${fmt(CHART_WIDTH)} × ${CHART_HEIGHT} chart: stride gets ${pSt!.wrongPct}% of the line's pixels wrong, LTTB ${pLt!.wrongPct}%, min/max ${pMm!.wrongPct}%, LTTB with ${fmt(pLt4!.points)} points ${pLt4!.wrongPct}%, M4 with ${fmt(pM4!.points)} points ${pM4!.wrongPct}%.`,
]);
