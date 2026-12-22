import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { BUFFER_CAPS, bufferCost, bufferRule, fixedRule, makeTrace, simulate, throughputRule, type Rule } from "./adaptive-bitrate-and-media-pipeline.js";

const TRACES = 100;
const traces = Array.from({ length: TRACES }, (_, s) => makeTrace(mulberry32(s), 600));

function score(rule: Rule, maxBufferS: number) {
  let stalls = 0;
  let stallS = 0;
  let kbps = 0;
  let startup = 0;
  let switches = 0;
  let qoe = 0;
  for (const t of traces) {
    const s = simulate(t, rule, 75, maxBufferS);
    stalls += s.stalls;
    stallS += s.stallS;
    kbps += s.bitrates.reduce((a, b) => a + b, 0) / s.bitrates.length;
    startup += s.startupS;
    switches += s.switches;
    qoe += s.qoe;
  }
  return { stalls, stallS, kbps: kbps / TRACES, startup: startup / TRACES, switches: switches / TRACES, qoe: qoe / TRACES };
}

const row = (name: string, r: ReturnType<typeof score>) => [
  name,
  r.stalls,
  r.stallS.toFixed(0),
  r.kbps.toFixed(0),
  r.startup.toFixed(1),
  r.switches.toFixed(1),
  r.qoe.toFixed(2),
];
const headers = ["rule", "stalls", "stalled s", "mean kbps", "startup s", "switches/video", "QoE/segment"];

const vod = {
  low: score(fixedRule(0), 60),
  high: score(fixedRule(4), 60),
  tput: score(throughputRule, 60),
  buf: score(bufferRule(8, 54), 60),
};
const live = { tput: score(throughputRule, 12), buf: score(bufferRule(4, 11), 12) };

section(`MODEL: a 5-minute video in 4 s segments (400–6000 kbps ladder) over ${TRACES} seeded 10-minute traces that switch between ~5, ~2 and ~0.6 Mbps`);
section("[1/3] On-demand player, buffer up to 60 s");
table(headers, [
  row("fixed 400 kbps", vod.low),
  row("fixed 6000 kbps", vod.high),
  row("throughput rule (last segment × 0.9)", vod.tput),
  row("buffer-based (reservoir 8 s, cushion 54 s)", vod.buf),
]);
section("[2/3] Live-like player, buffer up to 12 s");
table(headers, [row("throughput rule (last segment × 0.9)", live.tput), row("buffer-based (reservoir 4 s, cushion 11 s)", live.buf)]);
section("[3/3] Each viewer stops at a random second: how far ahead should the throughput rule buffer?");
const caps = BUFFER_CAPS.map((c) => ({ how: c.how, ...bufferCost(traces, c) }));
table(
  ["on-demand player", "stalls", "mean kbps", "QoE/segment", "MB fetched, never watched", "share never watched", "most MB held ahead"],
  caps.map((r) => [r.how, r.stalls, r.kbps, r.qoe.toFixed(2), r.wastedMB.toFixed(2), `${r.wastedPct}%`, r.peakMB.toFixed(1)]),
);
result([
  `60 s buffer: the throughput rule stalls ${vod.tput.stalls} times across ${TRACES} videos, buffer-based ${vod.buf.stalls}, at ${vod.tput.kbps.toFixed(0)} versus ${vod.buf.kbps.toFixed(0)} kbps.`,
  `12 s buffer: throughput ${live.tput.stalls} stalls, buffer-based ${live.buf.stalls}; buffer-based switches ${vod.buf.switches.toFixed(1)} times per video even with 60 s.`,
  `viewers who stop early: buffer up to 10 s ${caps[0]!.stalls} stalls and ${caps[0]!.wastedMB.toFixed(2)} MB never watched per viewer; 30 s ${caps[2]!.stalls} and ${caps[2]!.wastedMB.toFixed(2)} MB; 120 s still ${caps[4]!.stalls} stalls but ${caps[4]!.wastedMB.toFixed(2)} MB, ${caps[4]!.wastedPct}% of what they fetched.`,
]);
