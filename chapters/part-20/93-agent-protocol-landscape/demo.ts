import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { HANDLERS, PROTOCOLS, STRATEGIES, accepts, connect, fleet, traffic } from "./agent-protocol-landscape.js";

section("MODEL: one support product that uses every layer: a chat app, an agent, its tools, a partner agent, and a refunds view from a tool");

section("[1/3] Which protocol sits on which edge");
table(["protocol", "between", "carries", "over", "negotiates with"], PROTOCOLS.map((p) => [p.name, p.edge, p.carries, p.transport, p.negotiation]));

section("[2/3] 1,000 client and server pairs on mixed protocol versions");
const pairs = fleet(mulberry32(93), 1000);
const rows = STRATEGIES.map((s) => {
  const r = pairs.map((p) => connect(p, s));
  return [s, r.filter((x) => x.works && !x.fallback).length, r.filter((x) => x.fallback).length, r.filter((x) => !x.works && !x.silent).length, r.filter((x) => x.silent).length, r.reduce((n, x) => n + x.roundTrips, 0)];
});
table(["client", "full features", "works, text instead of the app view", "fails with a clear error", "fails silently or shows nothing", "round trips"], rows);

section("[3/3] 2,000 postMessage events reach the host's listener");
const msgs = traffic(mulberry32(930), 2000);
const declared = ["inline", "fullscreen"];
const forged = msgs.filter((m) => !m.legit);
const kinds = [...new Set(forged.map((m) => m.kind))];
table(
  ["kind of bad message", "count", ...HANDLERS],
  kinds.map((k) => {
    const ms = forged.filter((m) => m.kind === k);
    return [k, ms.length, ...HANDLERS.map((h) => ms.filter((m) => accepts(h, m, declared)).length)];
  }),
);
const accepted = HANDLERS.map((h) => forged.filter((m) => accepts(h, m, declared)).length);
const rejectedGood = HANDLERS.map((h) => msgs.filter((m) => m.legit && !accepts(h, m, declared)).length);
table(["handler", "bad messages acted on", "good messages refused"], HANDLERS.map((h, i) => [h, `${accepted[i]} of ${forged.length}`, rejectedGood[i]!]));

const [assume, negotiate] = rows;
const fromOtherApp = forged.filter((m) => m.source === "app B" && accepts(HANDLERS[1], m, declared)).length;
result([
  `sending the newest version and assuming features works fully for ${assume![1]} of 1,000 pairs and fails silently or shows nothing for ${assume![4]}; negotiating works for ${Number(negotiate![1]) + Number(negotiate![2])} (${negotiate![2]} with a text fallback for the app view), fails clearly for ${negotiate![3]}, and costs ${Number(negotiate![5]) - 1000} extra round trips.`,
  `a host that acts on every message acts on all ${forged.length} bad ones; checking the origin still lets ${accepted[1]} through, ${fromOtherApp} of them from another app that shares the sandbox origin; checking the source window leaves ${accepted[2]}, and adding the contract check leaves ${accepted[3]}, with ${rejectedGood[3]} good messages refused.`,
]);
