import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DEFENSES, ROLLOUT, SEARCH, TECHNIQUES, defend, endpoints, legit, probes, rollout, search, victims } from "./xs-leaks-and-side-channels.js";

section("MODEL: a web mail app; attacker pages that victims visit ask yes-or-no questions about their mailbox");

section("[1/3] 100,000 probes from attacker pages and 10,000 legitimate cross-site requests a day");
const ps = probes(mulberry32(128), 100_000);
const ls = legit(mulberry32(1281), 10_000);
const de = DEFENSES.map((d) => ({ how: d.how, ...defend(ps, ls, d) }));
table(
  ["defense", "answers leaked per 1,000 probes", "techniques that still work", "legitimate requests broken"],
  de.map((r) => [r.how, r.leaked.toFixed(1), TECHNIQUES.filter((_, i) => r.byTechnique[i]! > 0).map((t) => t.name).join(", ") || "none", String(r.broken)]),
);

section("[2/3] 2,000 victims with a 6-digit code in their mailbox; the attacker searches for it digit by digit");
const vs = victims(mulberry32(1282), 2_000);
const se = SEARCH.map((s) => ({ how: s.how, ...search(vs, s, mulberry32(1283)) }));
table(
  ["what the search endpoint reveals", "codes stolen before the victim left", "wrong codes", "median seconds to finish"],
  se.map((r) => [r.how, String(r.stolen), String(r.wrong), r.medianSeconds.toFixed(1)]),
);

section("[3/3] rolling out the isolation policy across 400 endpoints");
const es = endpoints(mulberry32(1284), 400);
const ro = ROLLOUT.map((r) => ({ how: r.how, ...rollout(es, r) }));
table(
  ["rollout", "endpoint-days of broken legitimate traffic", "endpoints with user data left open to probes"],
  ro.map((r) => [r.how, String(r.brokenDays), String(r.exposed)]),
);

result([
  `with no checks attacker pages learned ${de[0]!.leaked.toFixed(1)} answers per 1,000 probes; SameSite=Lax cut that to ${de[1]!.leaked.toFixed(1)} but broke ${de[1]!.broken} partner embeds; Fetch Metadata isolation on every endpoint left ${de[2]!.leaked.toFixed(1)} and broke ${de[2]!.broken} public images; adding frame-ancestors and COOP left ${de[4]!.leaked.toFixed(1)}, all from timing navigations, and COOP same-origin broke ${de[3]!.broken} payment popups that same-origin-allow-popups kept; a strict cookie on data APIs reached ${de[5]!.leaked.toFixed(1)}`,
  `a search that answered 404 for no results let attackers steal ${se[0]!.stolen} of 2,000 codes in a median ${se[0]!.medianSeconds.toFixed(1)} s; one frame per result still let them steal ${se[1]!.stolen}; uniform responses left only timing, which stole ${se[2]!.stolen} and guessed ${se[2]!.wrong} wrong; refusing cross-site search stole none`,
  `enforcing at once broke ${ro[0]!.brokenDays} endpoint-days of legitimate traffic; exempting whatever report-only saw broke ${ro[1]!.brokenDays} but left ${ro[1]!.exposed} endpoints with user data open, because attackers' probes were reported too; exempting by route inventory broke ${ro[2]!.brokenDays} and left none; never enforcing left all ${ro[3]!.exposed}`,
]);
