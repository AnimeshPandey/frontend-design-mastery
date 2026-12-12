import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { HTML_STRATEGIES, createServiceWorkerModel, htmlRun, navigations } from "./service-worker-cache.js";

const sw = createServiceWorkerModel({ initialClients: 3 });
sw.install("v1", ["/", "/app.js", "/app.css"]);
sw.activate({ skipWaiting: true });

const urls = ["/", "/app.js", "/app.css", "/api/x", "/", "/app.js", "/other"];
for (const u of urls) sw.navigate(u, "cache-first");

const sw2 = createServiceWorkerModel({ initialClients: 4 });
sw2.install("v1", ["/"]);
sw2.activate({ skipWaiting: true });
sw2.install("v2", ["/"]);
const waiting = sw2.waitingVersion();
const clientsBeforeClaim = sw2.controllingClients();
sw2.activate({ skipWaiting: true });

section("SIMULATION: cache-first navigations + skipWaiting update");
section("[1/3] Cache-first hit ratio");
table(
  ["metric", "value"],
  [
    ["hits", sw.hits()],
    ["misses", sw.misses()],
    ["hit ratio", sw.hitRatio().toFixed(2)],
    ["active version", sw.activeVersion() ?? "-"],
  ],
);
section("[2/3] Version bump");
table(
  ["phase", "waiting", "clients"],
  [
    ["v2 installed", waiting ?? "-", clientsBeforeClaim],
    ["after skipWaiting", sw2.waitingVersion() ?? "-", sw2.controllingClients()],
  ],
);
section("[3/3] 10,000 page loads on good, slow, lie-fi and offline networks: how the HTML arrives");
const navs = navigations(mulberry32(32), 10_000);
const html = HTML_STRATEGIES.map((x) => ({ how: x.how, ...htmlRun(navs, x) }));
table(
  ["HTML strategy", "p75 ms", "p99 ms", "error pages", "pages from an older release"],
  html.map((r) => [r.how, String(r.p75), String(r.p99), String(r.errors), String(r.stale)]),
);
result([
  `cache-first hit ratio ${sw.hitRatio().toFixed(2)} (${sw.hits()}h/${sw.misses()}m); skipWaiting clients ${sw2.controllingClients()}.`,
  "SW lifecycle: install → waiting → activate; cache-first serves precache.",
  `10,000 loads: without a worker ${html[0]!.errors} error pages; network-first p99 ${html[1]!.p99} ms; a 3 s timeout ${html[2]!.p99} ms; navigation preload p75 ${html[3]!.p75} ms against ${html[2]!.p75}; cache-first shell ${html[4]!.p75} ms but ${html[4]!.stale} pages from an older release.`,
]);
