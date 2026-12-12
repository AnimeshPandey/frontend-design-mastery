import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { EDGE, ROUTING, TELEMETRY, edge, requests, routing, signIns, telemetry, views } from "./data-residency-in-the-frontend.js";

section("MODEL: a SaaS product whose EU tenants have bought EU data residency; the backend already stores their data in the EU");

section("[1/3] page views from EU tenants, each sending events to six browser tools; two tools have no EU region");
const vs = views(mulberry32(127), 100_000);
const te = TELEMETRY.map((p) => ({ how: p.how, ...telemetry(vs, p) }));
table(
  ["where browser telemetry goes", "events with personal data leaving the EU, per 1,000 views", "error events still debuggable"],
  te.map((r) => [r.how, r.outside.toFixed(1), `${r.debuggable.toFixed(1)}%`]),
);

section("[2/3] 100,000 API requests a day from EU tenants' users; 12% from people working outside the EU");
const rs = requests(mulberry32(1271), 100_000);
const ed = EDGE.map((p) => ({ how: p.how, ...edge(rs, p) }));
table(
  ["where the edge handles requests", "personal responses decrypted outside the EU", "stored outside the EU", "API ms from abroad", "static assets ms from abroad"],
  ed.map((r) => [r.how, String(r.decrypted), String(r.stored), r.apiMs.toFixed(0), String(r.assetMs)]),
);

section("[3/3] 10,000 sign-ins a day; 40% start on the generic app.example.com page");
const ss = signIns(mulberry32(1272), 10_000);
const ro = ROUTING.map((p) => ({ how: p.how, ...routing(ss, p) }));
table(
  ["how the frontend finds the tenant's region", "emails processed outside the region", "failed first attempts", "support tickets"],
  ro.map((r) => [r.how, String(r.outside), String(r.failed), String(r.tickets)]),
);

result([
  `with every browser tool on its default region, ${te[0]!.outside.toFixed(1)} events per 1,000 views carried personal data out of the EU; EU regions cut that to ${te[1]!.outside.toFixed(1)}; scrubbing in the browser cut it to ${te[2]!.outside.toFixed(1)} but left ${te[2]!.debuggable.toFixed(1)}% of errors debuggable; an EU collector that swaps personal data for tokens reached ${te[3]!.outside.toFixed(1)} with ${te[3]!.debuggable.toFixed(1)}% debuggable`,
  `terminating TLS at the nearest data centre decrypted ${ed[0]!.decrypted} personal responses a day outside the EU and stored ${ed[0]!.stored}; not caching them still decrypted ${ed[1]!.decrypted}; EU-only processing decrypted none, at ${ed[2]!.apiMs.toFixed(0)} ms from abroad against ${ed[0]!.apiMs.toFixed(0)}, and keeping static assets on the global edge kept them at ${ed[3]!.assetMs} ms`,
  `a global sign-in page processed all ${ro[0]!.outside} emails outside the region; asking people to choose a region failed ${ro[1]!.failed} first attempts; regional links with a workspace prompt failed ${ro[2]!.failed}, and looking up forgotten workspaces in every region failed none but sent ${ro[3]!.outside} emails outside the region`,
]);
