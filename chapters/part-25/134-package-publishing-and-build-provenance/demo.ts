import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { INSTALLS, PUBLISHING, VERIFY, badVersions, ecosystem, install, spread, updates, verify } from "./package-publishing-and-build-provenance.js";

section("MODEL: an install-script worm among package maintainers, and one app's CI pulling from the same registry");

section("[1/3] 5,000 maintainers: a worm steals publishing credentials from every machine that installs an infected version");
const eco = ecosystem(mulberry32(134), 5_000);
const sp = PUBLISHING.map((p) => ({ how: p.how, ...spread(eco, p, mulberry32(1341)) }));
table(
  ["how maintainers publish", "maintainers compromised in 7 days", "packages republished with the worm"],
  sp.map((r) => [r.how, String(r.maintainers), String(r.packages)]),
);

section("[2/3] one app over a year: 40 malicious versions of packages in its tree, 30 security fixes it needs");
const bs = badVersions(mulberry32(1342), 40);
const ins = INSTALLS.map((s) => ({ how: s.how, ...install(bs, s, 30) }));
table(
  ["how the app installs", "CI runs that ran a malicious install script", "malicious versions shipped to users", "days of delay on security fixes"],
  ins.map((r) => [r.how, String(r.ciRuns), String(r.shipped), String(r.fixDelayDays)]),
);

const us = updates(mulberry32(1343), 2_000, 10);
section("[3/3] one app's install check for a year: 2,000 legitimate updates, and how many of 10 malicious versions of each kind it installed");
const ver = VERIFY.map((v) => ({ how: v.how, ...verify(us, v) }));
table(
  ["how the app checks provenance", "stolen token, no provenance", "stolen token, built in the attacker's repo", "malicious commit, built by its own workflow", "legitimate updates refused"],
  ver.map((r) => [r.how, String(r.token), String(r.attackerCi), String(r.ownWorkflow), String(r.refused)]),
);

result([
  `with long-lived tokens the worm reached ${sp[0]!.maintainers} maintainers and ${sp[0]!.packages} packages in a week; 7-day tokens left ${sp[1]!.maintainers}; 2FA on local publishing left ${sp[2]!.maintainers}; trusted publishing with tokens disallowed left ${sp[3]!.maintainers}, through stolen GitHub tokens that could push to an unprotected release branch; a reviewed release environment left ${sp[4]!.maintainers}, the 5 it started with`,
  `installing without a lockfile ran malicious install scripts in ${ins[0]!.ciRuns} CI runs and shipped ${ins[0]!.shipped} bad versions; a lockfile with a fast bot cut that to ${ins[1]!.ciRuns} runs and ${ins[1]!.shipped}; a 1-day minimum release age cut the runs to ${ins[2]!.ciRuns} and delayed fixes ${ins[2]!.fixDelayDays} days; blocking install scripts cut them to ${ins[3]!.ciRuns} and still shipped ${ins[3]!.shipped}; refusing trust downgrades shipped ${ins[4]!.shipped}; 7 days shipped ${ins[5]!.shipped} and delayed fixes ${ins[5]!.fixDelayDays} days`,
  `npm audit signatures passed all ${ver[0]!.token + ver[0]!.attackerCi + ver[0]!.ownWorkflow} malicious versions; requiring provenance stopped the ${ver[0]!.token} token publishes but not the ${ver[1]!.attackerCi} built in the attacker's repository, and refused ${ver[1]!.refused} legitimate updates; pinning the repository once a package has provenance let ${ver[2]!.token} and ${ver[2]!.attackerCi} through and refused ${ver[2]!.refused}; both still installed ${ver[3]!.attackerCi} built in the attacker's repository and refused ${ver[3]!.refused}; nothing stopped the ${ver[3]!.ownWorkflow} built by the package's own workflow`,
]);
