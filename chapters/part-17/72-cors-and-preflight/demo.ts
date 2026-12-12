import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { POLICIES, countRequests, credentialedReads, makeSession, sharedCache } from "./cors-and-preflight.js";

const CALLS = 1_000;
const SECONDS = 1_800;
const RTT = 80;
const calls = makeSession(mulberry32(72), CALLS, SECONDS);

section(`MODEL: an SPA on https://app.example.com makes ${CALLS} authenticated API calls in a ${SECONDS / 60}-minute session`);
section("[1/3] Requests on the wire: every call sends Authorization, so cross-origin calls are preflighted");
const modes = [
  { name: "cross-origin, no Access-Control-Max-Age (5 s default)", r: countRequests(calls, { maxAge: 5, sameOrigin: false }) },
  { name: "cross-origin, Access-Control-Max-Age: 7200", r: countRequests(calls, { maxAge: 7_200, sameOrigin: false }) },
  { name: "same origin through a /api proxy", r: countRequests(calls, { maxAge: 0, sameOrigin: true }) },
];
table(
  ["setup", "preflights", "requests", "requests per call", `added wait at ${RTT} ms RTT`],
  modes.map(({ name, r }) => [name, r.preflights, r.requests, (r.requests / CALLS).toFixed(2), `${((r.preflights * RTT) / 1000).toFixed(1)} s`]),
);

section("[2/3] Which origins get credentialed reads (Access-Control-Allow-Credentials: true)");
const policies = Object.entries(POLICIES).map(([name, allow]) => ({ name, ...credentialedReads(allow) }));
table(["origin check", "attacker origins allowed (of 6)", "real origins allowed (of 2)"], policies.map((p) => [p.name, p.attacker, p.legit]));

section("[3/3] A shared cache in front of GET /api/config (60-request TTL), 70% of requests from app, 30% from admin");
const caches = [
  { name: "no Vary: Origin", r: sharedCache(mulberry32(7_200), 10_000, 60, false) },
  { name: "Vary: Origin", r: sharedCache(mulberry32(7_200), 10_000, 60, true) },
];
table(["cache key", "cache hits", "hits the browser blocks (wrong Allow-Origin)"], caches.map(({ name, r }) => [name, r.hits, r.blocked]));

const [none, long, proxy] = modes.map((m) => m.r);
const reflect = policies[0]!;
const exact = policies[policies.length - 1]!;
result([
  `${CALLS} calls cost ${none!.requests} requests with no preflight cache, ${long!.requests} with max-age 7200 (one preflight per URL) and ${proxy!.requests} through a same-origin proxy.`,
  `reflecting Origin lets ${reflect.attacker} of 6 attacker origins read with credentials, an exact allowlist ${exact.attacker}; without Vary: Origin ${caches[0]!.r.blocked} of ${caches[0]!.r.hits} cache hits are blocked, with it ${caches[1]!.r.blocked}.`,
]);
