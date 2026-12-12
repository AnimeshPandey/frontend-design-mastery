import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { TIERS, evaluate, visitors, type Strategy } from "./adaptive-loading-and-device-tiers.js";

const N = 10_000;
const vs = visitors(mulberry32(83), N);
const share = (f: (v: (typeof vs)[number]) => boolean, of = vs) => `${((of.filter(f).length / of.length) * 100).toFixed(0)}%`;

section(`MODEL: ${N} visitors to a product page with a carousel, a 3D viewer and chat (2520 KB, 1320 KB of it JavaScript) or a lite version (320 KB)`);
section("[1/2] Who visits");
table(
  ["device tier", "share of visitors", "relative CPU speed", "memory", "of which send no client hints"],
  TIERS.map((t) => [t.name, share((v) => v.tier === t), t.speed, `${t.memoryGB} GB`, share((v) => !v.hints, vs.filter((v) => v.tier === t))]),
);

section("[2/2] Five ways to serve them");
const strategies: Strategy[] = ["full page for everyone", "lite page for everyone", "client hints; no hints means full", "client hints; no hints means lite", "lite first, upgrade after measuring"];
const runs = strategies.map((s) => ({ s, ...evaluate(vs, s) }));
table(
  ["strategy", "p75 load", "p75 load, low and very low tiers", "tabs killed for memory", "got the full experience", "mean transfer"],
  runs.map((r) => [r.s, `${(r.p75Ms / 1_000).toFixed(1)} s`, `${(r.p75LowMs / 1_000).toFixed(1)} s`, r.kills, `${(r.richShare * 100).toFixed(0)}%`, `${r.meanKB.toFixed(0)} KB`]),
);

const [full, lite, hintsFull, hintsLite, measured] = runs;
result([
  `p75 load ${(full!.p75Ms / 1_000).toFixed(1)} s with the full page for everyone (${full!.kills} tabs killed for memory) against ${(lite!.p75Ms / 1_000).toFixed(1)} s with the lite page; client hints reach ${(hintsFull!.p75Ms / 1_000).toFixed(1)} s but still kill ${hintsFull!.kills} tabs when missing hints mean full, or give only ${(hintsLite!.richShare * 100).toFixed(0)}% the full experience when they mean lite.`,
  `lite first and upgrading after measuring loads in ${(measured!.p75Ms / 1_000).toFixed(1)} s at p75, kills ${measured!.kills} tabs and gives ${(measured!.richShare * 100).toFixed(0)}% the full experience.`,
]);
