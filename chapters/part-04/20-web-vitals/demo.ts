import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import {
  INP_VIEWS,
  cumulativeLayoutShift,
  fieldVisits,
  inpReport,
  inpVerdict,
  interactionToNextPaint,
  largestContentfulPaint,
  type Trace,
} from "./web-vitals.js";

const base: Trace = {
  events: [
    { type: "paint", atMs: 200, elementId: "header", size: 10_000 },
    { type: "paint", atMs: 900, elementId: "hero-img", size: 120_000 },
    { type: "paint", atMs: 950, elementId: "caption", size: 4_000 },
    { type: "interaction", atMs: 1500, durationMs: 40 },
  ],
};

const withLongTask: Trace = {
  events: [
    ...base.events,
    { type: "long-task", atMs: 1480, durationMs: 240 },
  ],
};

const withShift: Trace = {
  events: [
    ...withLongTask.events,
    { type: "shift", atMs: 1000, score: 0.12 },
    { type: "shift", atMs: 1100, score: 0.05 },
  ],
};

const lcp = largestContentfulPaint(base);
const inpBase = interactionToNextPaint(base);
const inpBad = interactionToNextPaint(withLongTask);
const cls = cumulativeLayoutShift(withShift);

section("SIMULATION: synthetic performance trace (LCP / INP / CLS)");
section("[1/3] Identify LCP element");
table(
  ["metric", "value"],
  [
    ["LCP element", lcp.elementId ?? "none"],
    ["LCP ms", lcp.lcpMs ?? -1],
    ["LCP size", lcp.size],
  ],
);
const clsRounded = Number(cls.toFixed(2));
section("[2/3] Inject long task and layout shifts");
table(
  ["scenario", "INP ms", "CLS"],
  [
    ["interaction only", inpBase, 0],
    ["+ long task on click", inpBad, 0],
    ["+ shifts", inpBad, clsRounded],
  ],
);
section("[3/3] One page, four ways to report its responsiveness over 2,000 field visits");
const visits = fieldVisits(mulberry32(20), 2_000);
const views = INP_VIEWS.map((v) => ({ how: v.how, ms: inpReport(visits, v) }));
table(
  ["how it is measured", "reported ms", "verdict"],
  views.map((r) => [r.how, String(r.ms), inpVerdict(r.ms)]),
);
result([
  `LCP=${lcp.elementId}@${lcp.lcpMs}ms; INP ${inpBase}→${inpBad} ms; CLS ${clsRounded}.`,
  "Simplified formulas on synthetic traces: hero wins LCP; long task inflates INP; shifts add CLS.",
  `same page: the lab said ${views[0]!.ms} ms (${inpVerdict(views[0]!.ms)}), the field mean ${views[1]!.ms} ms, the slowest interaction at p75 ${views[2]!.ms} ms, and INP at p75 ${views[3]!.ms} ms (${inpVerdict(views[3]!.ms)}).`,
]);
