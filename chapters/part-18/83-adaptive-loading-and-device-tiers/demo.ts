import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { REVISITS, TIERS, VISITS, evaluate, laterNets, revisitRun, visitors, type Strategy } from "./adaptive-loading-and-device-tiers.js";

const N = 10_000;
const rng = mulberry32(83);
const vs = visitors(rng, N);
const share = (f: (v: (typeof vs)[number]) => boolean, of = vs) => `${((of.filter(f).length / of.length) * 100).toFixed(0)}%`;

section(`MODEL: ${N} visitors to a product page with a carousel, a 3D viewer and chat (2520 KB, 1320 KB of it JavaScript) or a lite version (320 KB)`);
section("[1/3] Who visits");
table(
  ["device tier", "share of visitors", "relative CPU speed", "memory", "of which send no client hints"],
  TIERS.map((t) => [t.name, share((v) => v.tier === t), t.speed, `${t.memoryGB} GB`, share((v) => !v.hints, vs.filter((v) => v.tier === t))]),
);

section("[2/3] Five ways to serve them");
const strategies: Strategy[] = ["full page for everyone", "lite page for everyone", "client hints; no hints means full", "client hints; no hints means lite", "lite first, upgrade after measuring"];
const runs = strategies.map((s) => ({ s, ...evaluate(vs, s) }));
table(
  ["strategy", "p75 load", "p75 load, low and very low tiers", "tabs killed for memory", "got the full experience", "mean transfer"],
  runs.map((r) => [r.s, `${(r.p75Ms / 1_000).toFixed(1)} s`, `${(r.p75LowMs / 1_000).toFixed(1)} s`, r.kills, `${(r.richShare * 100).toFixed(0)}%`, `${r.meanKB.toFixed(0)} KB`]),
);

section(`[3/3] Remembering the verdict: the same visitors come back for ${VISITS} visits each (${N * VISITS} visits), on a network drawn afresh every visit`);
const nets = laterNets(rng, vs);
const kept = REVISITS.map((r) => ({ how: r.how, ...revisitRun(vs, nets, r) }));
const s1 = (ms: number) => `${(ms / 1_000).toFixed(1)} s`;
table(
  ["returning visitors", "got the full experience", "full page sent on 3G or 2G", "capable device on 4G kept lite", "p75 load on 4G", "p75 load on 3G or 2G", "mean transfer"],
  kept.map((r) => [r.how, `${(r.richShare * 100).toFixed(0)}%`, r.fullOnSlow, r.missed, s1(r.p75FastMs), s1(r.p75SlowMs), `${r.meanKB.toFixed(0)} KB`]),
);

const [full, lite, hintsFull, hintsLite, measured] = runs;
const [every, verdict, device] = kept;
result([
  `p75 load ${(full!.p75Ms / 1_000).toFixed(1)} s with the full page for everyone (${full!.kills} tabs killed for memory) against ${(lite!.p75Ms / 1_000).toFixed(1)} s with the lite page; client hints reach ${(hintsFull!.p75Ms / 1_000).toFixed(1)} s but still kill ${hintsFull!.kills} tabs when missing hints mean full, or give only ${(hintsLite!.richShare * 100).toFixed(0)}% the full experience when they mean lite.`,
  `lite first and upgrading after measuring loads in ${(measured!.p75Ms / 1_000).toFixed(1)} s at p75, kills ${measured!.kills} tabs and gives ${(measured!.richShare * 100).toFixed(0)}% the full experience.`,
  `over ${VISITS} visits, a cookie with the first verdict saves ${Math.round(every!.meanKB) - Math.round(verdict!.meanKB)} KB a visit but sends ${verdict!.fullOnSlow} full pages to 3G or 2G (p75 there ${s1(verdict!.p75SlowMs)}, not ${s1(every!.p75SlowMs)}) and keeps ${verdict!.missed} capable visits lite; keeping only the device verdict makes no mistakes and saves ${Math.round(every!.meanKB) - Math.round(device!.meanKB)} KB, but the 4G p75 goes from ${s1(every!.p75FastMs)} to ${s1(device!.p75FastMs)}.`,
]);
