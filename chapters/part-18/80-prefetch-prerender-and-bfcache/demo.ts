import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { backNavigations, browse, makeSite, type PageTraits, type Policy } from "./prefetch-prerender-and-bfcache.js";

const ROUTES = 40;
const LINKS = 8;
const NAVS = 10_000;
const site = makeSite(mulberry32(80), ROUTES, LINKS);

section(`MODEL: ${NAVS} navigations on a ${ROUTES}-page site with ${LINKS} links per page; 90% follow a link, 85% of clicks are preceded by a hover`);
section("[1/2] Prefetch and prerender policies");
const policies: Policy[] = ["no prefetch", "prefetch every link in the viewport", "prefetch on hover (65 ms)", "prefetch the 2 most likely next pages", "prerender the most likely next page"];
const runs = policies.map((p) => ({ p, ...browse(mulberry32(8_000), site, p, NAVS) }));
table(
  ["policy", "navigations sped up", "wasted transfer per navigation", "mean navigation time"],
  runs.map((r) => [r.p, `${(r.hitRate * 100).toFixed(1)}%`, `${r.wastedKB.toFixed(0)} KB`, `${r.meanMs.toFixed(0)} ms`]),
);

section("[2/2] 2000 back and forward navigations to a page, by what the page does");
const pages: { name: string; p: PageTraits }[] = [
  { name: "no blockers", p: { unloadListener: false, noStore: false, openWebSocket: false } },
  { name: "an unload listener (analytics beacon)", p: { unloadListener: true, noStore: false, openWebSocket: false } },
  { name: "Cache-Control: no-store on the HTML", p: { unloadListener: false, noStore: true, openWebSocket: false } },
  { name: "a WebSocket left open", p: { unloadListener: false, noStore: false, openWebSocket: true } },
];
const back = pages.map(({ name, p }) => ({ name, ...backNavigations(mulberry32(8_001), p, 2_000) }));
table(["page", "restored from the back/forward cache", "mean back navigation"], back.map((b) => [b.name, `${(b.restoredRate * 100).toFixed(0)}%`, `${b.meanMs.toFixed(0)} ms`]));

const [none, all, hover, top2, prerender] = runs;
result([
  `mean navigation ${none!.meanMs.toFixed(0)} ms with no prefetch; every link ${all!.meanMs.toFixed(0)} ms wasting ${all!.wastedKB.toFixed(0)} KB a navigation, hover ${hover!.meanMs.toFixed(0)} ms wasting ${hover!.wastedKB.toFixed(0)} KB, top 2 ${top2!.meanMs.toFixed(0)} ms, prerender ${prerender!.meanMs.toFixed(0)} ms wasting ${prerender!.wastedKB.toFixed(0)} KB.`,
  `back navigations restore from the back/forward cache ${(back[0]!.restoredRate * 100).toFixed(0)}% of the time with no blockers and ${(back[1]!.restoredRate * 100).toFixed(0)}% with an unload listener (${back[0]!.meanMs.toFixed(0)} ms against ${back[1]!.meanMs.toFixed(0)} ms).`,
]);
