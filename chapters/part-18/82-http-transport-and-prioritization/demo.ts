import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ORIGINS, load, loadOrigins, page, type Network, type Transport } from "./http-transport-and-prioritization.js";

const CLEAN: Network = { kbPerMs: 0.625, rttMs: 80, loss: 0 };
const LOSSY: Network = { ...CLEAN, loss: 0.02 };
const total = page(false).reduce((a, r) => a + r.kb, 0);

section(`MODEL: a product page of 31 resources (${total} KB) over a 5 Mbps link with an 80 ms round trip; the hero image is the largest contentful paint`);
section("[1/3] Clean network: protocol, prioritisation and fetchpriority");
const setups: [string, Transport, boolean][] = [
  ["HTTP/1.1, 6 connections", { protocol: "HTTP/1.1", prioritize: false }, false],
  ["HTTP/2, server ignores priorities", { protocol: "HTTP/2", prioritize: false }, false],
  ["HTTP/2, browser default priorities", { protocol: "HTTP/2", prioritize: true }, false],
  ["HTTP/2, fetchpriority high on the hero, low below the fold", { protocol: "HTTP/2", prioritize: true }, true],
  ["HTTP/3, same priorities", { protocol: "HTTP/3", prioritize: true }, true],
];
const clean = setups.map(([name, t, fp]) => ({ name, ...load(mulberry32(82), page(fp), t, CLEAN) }));
table(["setup", "text rendered (CSS and fonts)", "largest contentful paint", "page complete"], clean.map((c) => [c.name, `${c.firstRender} ms`, `${c.lcp} ms`, `${c.complete} ms`]));

section("[2/3] 2% packet loss: median of 25 loads, HTTP/2 over TCP against HTTP/3 over QUIC");
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const lossy = (["HTTP/2", "HTTP/3"] as const).map((protocol) => {
  const runs = Array.from({ length: 25 }, (_, i) => load(mulberry32(8_200 + i), page(true), { protocol, prioritize: true }, LOSSY));
  return { protocol, lcp: median(runs.map((r) => r.lcp)), complete: median(runs.map((r) => r.complete)), heldBack: median(runs.map((r) => r.heldBack)) };
});
const h2Clean = clean[3]!;
const h3Clean = clean[4]!;
table(
  ["protocol", "largest contentful paint, clean", "with 2% loss", "page complete, clean", "with 2% loss", "resources held back by another stream's loss"],
  lossy.map((l) => {
    const c = l.protocol === "HTTP/2" ? h2Clean : h3Clean;
    return [l.protocol, `${c.lcp} ms`, `${l.lcp} ms`, `${c.complete} ms`, `${l.complete} ms`, `${l.heldBack} of 31`];
  }),
);

section("[3/3] Images or fonts moved to other origins: one HTTP/2 connection each, fetchpriority on, clean network");
const origins = ORIGINS.map((o) => ({ how: o.how, ...loadOrigins(page(true), o, CLEAN) }));
table(["where the resources live", "connections", "text rendered (CSS and fonts)", "largest contentful paint"], origins.map((o) => [o.how, String(o.connections), `${o.firstRender} ms`, `${o.lcp} ms`]));

const [h1, h2none, h2default, h2fp, h3] = clean;
const [one, images, fonts, preconnected, both] = origins;
result([
  `largest contentful paint ${h1!.lcp} ms on HTTP/1.1, ${h2none!.lcp} ms on HTTP/2 without priorities, ${h2default!.lcp} ms with default priorities, ${h2fp!.lcp} ms with fetchpriority, ${h3!.lcp} ms on HTTP/3; page complete stays between ${Math.min(...clean.slice(1).map((c) => c.complete))} and ${Math.max(...clean.map((c) => c.complete))} ms.`,
  `with 2% loss the median largest contentful paint is ${lossy[0]!.lcp} ms on HTTP/2 and ${lossy[1]!.lcp} ms on HTTP/3; the page completes at ${lossy[0]!.complete} and ${lossy[1]!.complete} ms, and ${lossy[0]!.heldBack} against ${lossy[1]!.heldBack} of 31 resources wait for another stream's lost packet.`,
  `text renders at ${one!.firstRender} ms and the hero at ${one!.lcp} ms on one origin; images on a second origin ${images!.firstRender} and ${images!.lcp} ms; fonts on a font host ${fonts!.firstRender} ms, or ${preconnected!.firstRender} with preconnect; both moved ${both!.firstRender} and ${both!.lcp} ms.`,
]);
