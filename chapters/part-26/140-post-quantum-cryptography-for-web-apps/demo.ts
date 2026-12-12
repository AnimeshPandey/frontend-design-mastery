import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CLASSES, PLANS, TLS, TOKENS, handshakes, harvest, quantumYears, tokens } from "./post-quantum-cryptography-for-web-apps.js";

section("MODEL: a web app with a CDN in front of its origin, recorded by an adversary who can wait for a quantum computer");

section("[1/3] Harvest now, decrypt later: records still secret when a quantum computer reads them, averaged over 2,000 arrival dates");
const qs = quantumYears(mulberry32(140), 2_000);
const hv = PLANS.map((p) => ({ how: p.how, x: harvest(qs, p) }));
table(
  ["migration plan", ...CLASSES.map((c) => c.name)],
  hv.map((r) => [r.how, ...r.x.map(String)]),
);

section("[2/3] 100,000 TLS connections: what post-quantum costs on the wire");
const hs = TLS.map((t) => ({ how: t.how, ...handshakes(mulberry32(1401), 100_000, t) }));
table(
  ["handshake", "extra kB per connection", "extra handshake ms (mean)", "extra handshake ms (p95)"],
  hs.map((r) => [r.how, String(r.kb), String(r.meanMs), String(r.p95Ms)]),
);

section("[3/3] The session token in a cookie, per million page loads");
const tk = TOKENS.map((t) => ({ how: t.how, ...tokens(mulberry32(1402), 10_000, t) }));
table(
  ["session token", "value bytes", "cookies needed", "GB uploaded in cookies", "forgery safe from quantum attack"],
  tk.map((r) => [r.how, String(r.bytes), String(r.cookies), String(r.gbPerMillion), r.quantumSafe ? "yes" : "no"]),
);

result([
  `waiting for defaults left ${hv[0]!.x[2]} private messages and ${hv[0]!.x[3]} health records readable while still secret; hybrid key agreement at the CDN now cut them to ${hv[1]!.x[2]} and ${hv[1]!.x[3]}; post-quantum TLS to the origin in year 1 to ${hv[2]!.x[2]} and ${hv[2]!.x[3]}; app-layer encryption to ${hv[3]!.x[2]} and ${hv[3]!.x[3]}; session tokens stayed at ${hv[0]!.x[0]} because they expire long before any arrival date`,
  `hybrid key agreement added ${hs[1]!.kb} kB and ${hs[1]!.meanMs} ms per handshake (p95 ${hs[1]!.p95Ms}); post-quantum certificates ${hs[2]!.kb} kB and ${hs[2]!.meanMs} ms (p95 ${hs[2]!.p95Ms}); reusing connections cut that to ${hs[3]!.kb} kB and ${hs[3]!.meanMs} ms`,
  `an ES256 token was ${tk[0]!.bytes} bytes and ${tk[0]!.gbPerMillion} GB of cookies per million page loads; ML-DSA-44 ${tk[1]!.bytes} bytes and ${tk[1]!.gbPerMillion} GB; ML-DSA-65 ${tk[2]!.bytes} bytes in ${tk[2]!.cookies} cookies; an opaque session ID ${tk[3]!.bytes} bytes and ${tk[3]!.gbPerMillion} GB; an HMAC token ${tk[4]!.bytes} bytes, both safe from quantum forgery`,
]);
