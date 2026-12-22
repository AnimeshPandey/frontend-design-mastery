import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { KINDS, PIPELINES, POLLUTION, TT, attempts, payloads, pollute, sanitize, sinks, trustedTypes } from "./dom-xss-gadgets-and-sanitizers.js";

section("MODEL: a project tracker whose comments allow formatting, with 1,200 places in the code that write HTML, URLs or code");

section("[1/3] 10,000 malicious comments against six ways of rendering user HTML");
const ps = payloads(mulberry32(129), 10_000);
const sa = PIPELINES.map((p) => ({ how: p.how, ...sanitize(ps, p) }));
table(
  ["how comments are rendered", "payloads that ran or subverted app code", "kinds that still work", "comments whose heading links broke"],
  sa.map((r) => [r.how, String(r.ran), KINDS.filter((_, i) => r.byKind[i]! > 0).join(", ") || "none", String(r.anchorsBroken)]),
);

section("[2/3] 1,200 injection sinks today and 200 more over a year; 3% receive attacker-influenced strings");
const ss = sinks(mulberry32(1291), 1_200, 200);
const tt = TT.map((t) => ({ how: t.how, ...trustedTypes(ss, t) }));
table(
  ["how sinks are controlled", "exploitable sinks after a year", "library features broken"],
  tt.map((r) => [r.how, String(r.exploitable), String(r.broken)]),
);

section("[3/3] 10,000 prototype pollution attempts through URL parameters and imported settings");
const as = attempts(mulberry32(1292), 10_000);
const po = POLLUTION.map((p) => ({ how: p.how, ...pollute(as, p) }));
table(
  ["defense", "attempts that polluted Object.prototype", "attempts that reached a script gadget", "libraries broken"],
  po.map((r) => [r.how, String(r.polluted), String(r.xss), String(r.librariesBroken)]),
);

result([
  `a regex allowlist on the server let ${sa[0]!.ran} of 10,000 malicious comments run; DOMPurify cut that to ${sa[1]!.ran}, from clobbered app globals, framework gadgets and parser mutations, and editing its output before innerHTML raised it to ${sa[2]!.ran}; prefixing ids and names and dropping data- attributes cut it to ${sa[3]!.ran}; setHTML stopped every mutation; allowing id and name for heading links left ${sa[4]!.ran} clobbering payloads, and its default config, which drops them, left ${sa[5]!.ran} but broke ${sa[5]!.anchorsBroken} comments' heading links`,
  `a lint rule left ${tt[0]!.exploitable} exploitable sinks after a year, about half in libraries; report-only Trusted Types left ${tt[1]!.exploitable} on rare paths and in new code; enforcing with a pass-through default policy left all ${tt[2]!.exploitable}; named policies and a sanitizing default policy left ${tt[3]!.exploitable} and broke ${tt[3]!.broken} library features that build code or load scripts from unknown hosts`,
  `with no checks ${po[0]!.xss} of 10,000 pollution attempts reached a script gadget; dropping __proto__ keys left ${po[1]!.xss} through constructor.prototype and a dependency's merge; dropping all three keys left ${po[2]!.xss} through a dependency's own merge; freezing Object.prototype left ${po[3]!.xss} and broke ${po[3]!.librariesBroken} of ${40} libraries that patch prototypes late`,
]);
