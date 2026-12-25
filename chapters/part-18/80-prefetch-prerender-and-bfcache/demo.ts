import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { RESTORES, backNavigations, backTrips, browse, makeSite, restoreRun, type PageTraits, type Policy } from "./prefetch-prerender-and-bfcache.js";

const ROUTES = 40;
const LINKS = 8;
const NAVS = 10_000;
const site = makeSite(mulberry32(80), ROUTES, LINKS);

section(`MODEL: ${NAVS} navigations on a ${ROUTES}-page site with ${LINKS} links per page; 90% follow a link, 85% of clicks are preceded by a hover`);
section("[1/3] Prefetch and prerender policies");
const policies: Policy[] = ["no prefetch", "prefetch every link in the viewport", "prefetch on hover (65 ms)", "prefetch the 2 most likely next pages", "prerender the most likely next page"];
const runs = policies.map((p) => ({ p, ...browse(mulberry32(8_000), site, p, NAVS) }));
table(
  ["policy", "navigations sped up", "wasted transfer per navigation", "mean navigation time"],
  runs.map((r) => [r.p, `${(r.hitRate * 100).toFixed(1)}%`, `${r.wastedKB.toFixed(0)} KB`, `${r.meanMs.toFixed(0)} ms`]),
);

section("[2/3] 2000 back and forward navigations to a page in desktop Firefox, by what the page does");
const pages: { name: string; p: PageTraits }[] = [
  { name: "no blockers", p: { unloadListener: false, noStore: false, openWebSocket: false } },
  { name: "an unload listener (analytics beacon)", p: { unloadListener: true, noStore: false, openWebSocket: false } },
  { name: "Cache-Control: no-store on the HTML", p: { unloadListener: false, noStore: true, openWebSocket: false } },
  { name: "a WebSocket left open", p: { unloadListener: false, noStore: false, openWebSocket: true } },
];
const back = pages.map(({ name, p }) => ({ name, ...backNavigations(mulberry32(8_001), p, 2_000) }));
table(["page", "restored from the back/forward cache", "mean back navigation"], back.map((b) => [b.name, `${(b.restoredRate * 100).toFixed(0)}%`, `${b.meanMs.toFixed(0)} ms`]));

section("[3/3] Restored but out of date: 2000 back navigations to a product list whose data changes every 5 minutes on average, after 5 s to 10 min away");
const trips = backTrips(mulberry32(8_002), 2_000);
const restores = RESTORES.map((r) => ({ how: r.how, ...restoreRun(trips, r) }));
table(
  ["on a restore", "screen settled after", "left showing outdated data", "transfer per back navigation"],
  restores.map((r) => [r.how, `${r.settledMs} ms`, `${r.outdatedPct}%`, `${r.kb} KB`]),
);

const [none, all, hover, top2, prerender] = runs;
const [notCached, stale, reload, after60, refetch] = restores;
result([
  `mean navigation ${none!.meanMs.toFixed(0)} ms with no prefetch; every link ${all!.meanMs.toFixed(0)} ms wasting ${all!.wastedKB.toFixed(0)} KB a navigation, hover ${hover!.meanMs.toFixed(0)} ms wasting ${hover!.wastedKB.toFixed(0)} KB, top 2 ${top2!.meanMs.toFixed(0)} ms, prerender ${prerender!.meanMs.toFixed(0)} ms wasting ${prerender!.wastedKB.toFixed(0)} KB.`,
  `back navigations restore from the back/forward cache ${(back[0]!.restoredRate * 100).toFixed(0)}% of the time with no blockers and ${(back[1]!.restoredRate * 100).toFixed(0)}% with an unload listener (${back[0]!.meanMs.toFixed(0)} ms against ${back[1]!.meanMs.toFixed(0)} ms).`,
  `restored product list: nothing refreshed ${stale!.settledMs} ms but ${stale!.outdatedPct}% left outdated; refetch in every pageshow ${refetch!.settledMs} ms and ${refetch!.kb} KB, ${refetch!.outdatedPct}% outdated; after 60 s away ${after60!.outdatedPct}% outdated; location.reload() ${reload!.settledMs} ms and ${reload!.kb} KB, slower than not caching (${notCached!.settledMs} ms).`,
]);
