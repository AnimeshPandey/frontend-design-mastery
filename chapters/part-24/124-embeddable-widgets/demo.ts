import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { EMBED, SIGNIN, VERSIONS, embed, hosts, integrators, release, signIn, visitors } from "./embeddable-widgets.js";

section("MODEL: a support-chat and analytics widget that customers embed in their own sites and apps");

section("[1/3] 1,000 host pages; 40% style elements by tag, 20% set unexpected inherited fonts, 8% patch built-ins, 35% need a taller widget");
const hs = hosts(mulberry32(124), 1_000);
const em = EMBED.map((p) => ({ how: p.how, ...embed(hs, p) }));
table(
  ["how the widget is embedded", "hosts where it looks wrong", "hosts it breaks", "script collisions", "hosts whose scripts can read it"],
  em.map((r) => [r.how, String(r.wrong), String(r.breaksHost), String(r.collide), String(r.readable)]),
);

section("[2/3] 10,000 visitors; 35% on browsers that block third-party cookies; 70% already signed in on the widget's site; 1-6 host sites each");
const vs = visitors(mulberry32(1241), 10_000);
const si = SIGNIN.map((p) => ({ how: p.how, ...signIn(vs, p) }));
table(
  ["how the widget knows who is signed in", "visits stuck signed out", "sign-ins and prompts per visitor", "needs work on each host's server"],
  si.map((r) => [r.how, `${r.stuck.toFixed(1)}%`, r.prompts.toFixed(2), r.hostWork ? "yes" : "no"]),
);

section("[3/3] 1,000 host sites over two years; 24 releases, 4 with breaking changes and 4 with security fixes; 20% of hosts never update");
const is = integrators(mulberry32(1242), 1_000);
const re = VERSIONS.map((p) => ({ how: p.how, ...release(is, p) }));
table(
  ["how versions reach host sites", "days broken per host", "days without a released fix, per host", "versions kept working"],
  re.map((r) => [r.how, r.broken.toFixed(1), r.exposed.toFixed(1), String(r.kept)]),
);

result([
  `adding markup to the host page looked wrong on ${em[0]!.wrong} of 1,000 hosts and broke ${em[0]!.breaksHost}; a shadow root cut that to ${em[1]!.wrong} and 0 but still shared scripts with the host (${em[1]!.collide} collisions); an iframe isolated both, and reporting its height fixed the ${em[2]!.wrong} hosts where a fixed frame cut it off`,
  `a normal cookie left ${si[0]!.stuck.toFixed(1)}% of visits stuck signed out; a partitioned cookie fixed that at ${si[1]!.prompts.toFixed(2)} sign-ins per visitor; storage access needed ${si[2]!.prompts.toFixed(2)} prompts; a token from the host's server needed none but needs work on every host`,
  `always serving the latest version broke each host for ${re[0]!.broken.toFixed(1)} days; pinning exact versions left hosts ${re[1]!.exposed.toFixed(1)} days without a released fix; majors in the URL cut that to ${re[2]!.exposed.toFixed(1)} with ${re[2]!.kept} majors live at once; a host-named API version broke nothing and missed no fix at the cost of ${re[3]!.kept} behaviors in one build`,
]);
