import { result, section, table } from "../lib/demo-format.js";
import { createServiceWorkerModel } from "./service-worker-cache.js";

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
section("[3/3] What the numbers mean");
section("  Precache hits raise ratio; skipWaiting activates the waiting worker.");
result([
  `cache-first hit ratio ${sw.hitRatio().toFixed(2)} (${sw.hits()}h/${sw.misses()}m); skipWaiting clients ${sw2.controllingClients()}.`,
  "SW lifecycle: install → waiting → activate; cache-first serves precache.",
]);
