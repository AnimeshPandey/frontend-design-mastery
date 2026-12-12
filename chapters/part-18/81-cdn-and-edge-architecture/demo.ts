import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { POPS, simulate, taggedWith, traffic, type Options } from "./cdn-and-edge-architecture.js";

const N = 200_000;
const SECONDS = 600;
const reqs = traffic(mulberry32(81), N, SECONDS);

section(`MODEL: ${N} page requests over ${SECONDS} s to ${POPS} edge locations; 5000 product and 50 category pages; 30% of links carry tracking parameters; 60 s TTL`);
section("[1/3] Caching layers, added one at a time");
const full: Options = { cdn: true, key: "normalized URL", shield: true, swr: true };
const layers: [string, Options][] = [
  ["no CDN", { cdn: false, key: "raw URL", shield: false, swr: false }],
  ["CDN, cache key = the full URL", { cdn: true, key: "raw URL", shield: false, swr: false }],
  ["+ key drops tracking parameters and sorts the rest", { cdn: true, key: "normalized URL", shield: false, swr: false }],
  ["+ origin shield", { cdn: true, key: "normalized URL", shield: true, swr: false }],
  ["+ stale-while-revalidate (300 s)", full],
];
const runs = layers.map(([name, o]) => ({ name, ...simulate(reqs, o) }));
table(
  ["setup", "edge hit rate", "origin requests", "requests that waited for the origin", "mean latency"],
  runs.map((r) => [r.name, `${(r.edgeHitRate * 100).toFixed(1)}%`, r.origin, r.waitedForOrigin, `${r.meanMs.toFixed(0)} ms`]),
);

section("[2/3] Personalised HTML: vary the cache on the cookie, or compute a small variant at the edge");
const personal = (["Vary: Cookie", "edge variant"] as const).map((key) => ({ key, ...simulate(reqs, { ...full, key }) }));
table(
  ["cache key", "edge hit rate", "origin requests", "mean latency"],
  personal.map((p) => [p.key === "edge variant" ? "edge variant (signed in × 5 countries)" : p.key, `${(p.edgeHitRate * 100).toFixed(1)}%`, p.origin, `${p.meanMs.toFixed(0)} ms`]),
);

section("[3/3] Product 7's price changes at 300 s: purge everything, or only what is tagged with product 7");
const purges = [
  { name: "purge everything", match: () => true },
  { name: "purge by surrogate key product:7", match: (key: string) => taggedWith(key, 7) },
].map((p) => ({ name: p.name, ...simulate(reqs, { ...full, swr: false, purge: { at: 300, match: p.match } }) }));
table(["purge", "objects removed", "origin requests in the 10 s before", "origin requests in the 10 s after"], purges.map((p) => [p.name, p.purged, p.originBefore, p.originAfter]));

const [none, raw, norm, shield, swr] = runs;
const [vary, variant] = personal;
const [everything, tagged] = purges;
result([
  `edge hit rate ${(raw!.edgeHitRate * 100).toFixed(1)}% keyed by the full URL, ${(norm!.edgeHitRate * 100).toFixed(1)}% with a normalised key; origin requests fall from ${none!.origin} to ${raw!.origin}, ${norm!.origin} and ${shield!.origin} with a shield; stale-while-revalidate keeps them at ${swr!.origin} but cuts requests that wait for the origin to ${swr!.waitedForOrigin}.`,
  `Vary: Cookie hits ${(vary!.edgeHitRate * 100).toFixed(1)}% against ${(variant!.edgeHitRate * 100).toFixed(1)}% for an edge variant; purging everything removes ${everything!.purged} objects and sends ${everything!.originAfter} requests to origin in 10 s, a surrogate key removes ${tagged!.purged} and sends ${tagged!.originAfter}.`,
]);
