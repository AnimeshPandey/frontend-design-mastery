import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { THIRD_PARTIES, exposedApps, makeApps, makeEcosystem, mainThread, tamperedRuns, type InstallPolicy } from "./supply-chain-and-third-party-scripts.js";

const PACKAGES = 3_000;
const APPS = 200;
const DIRECT = 25;
const WINDOW = 6;
const deps = makeEcosystem(mulberry32(74), PACKAGES);
const apps = makeApps(mulberry32(740), deps, APPS, DIRECT);
const reach = Array.from({ length: PACKAGES }, (_, p) => apps.filter((a) => a.has(p)).length);
const popular = reach.indexOf(Math.max(...reach));
const median = [...reach].sort((a, b) => a - b)[PACKAGES / 2]!;
const meanInstalled = apps.reduce((a, s) => a + s.size, 0) / APPS;

section(`MODEL: ${APPS} apps, each declaring ${DIRECT} dependencies from an ecosystem of ${PACKAGES} packages`);
section(`[1/3] A malicious version of the most depended-on package is live for ${WINDOW} hours`);
const policies: InstallPolicy[] = ["version ranges, no lockfile", "lockfile, update bot merges daily", "lockfile, 3-day minimum release age"];
const exposure = policies.map((p) => ({ p, n: exposedApps(mulberry32(7_400), apps, popular, p, WINDOW) }));
table(["install policy", `apps that contain package ${popular}`, "apps that install the malicious version"], exposure.map((e) => [e.p, reach[popular]!, e.n]));

section("[2/3] One third-party script's CDN is compromised and serves a modified file");
const rows = THIRD_PARTIES.map((t) => [t.name, t.evergreen ? "yes" : "no", tamperedRuns(t.name, false) ? "runs" : "blocked", tamperedRuns(t.name, true) ? "runs" : "blocked"]);
table(["compromised script", "evergreen URL (no SRI possible)", "without SRI", "SRI on every pinned script"], rows);
const runsWithout = THIRD_PARTIES.filter((t) => tamperedRuns(t.name, false)).length;
const runsWith = THIRD_PARTIES.filter((t) => tamperedRuns(t.name, true)).length;

section("[3/3] Main-thread cost of the six third parties over 1000 page loads");
const eager = mainThread(mulberry32(7_401), 1_000, false);
const lazy = mainThread(mulberry32(7_401), 1_000, true);
table(
  ["loading", "main-thread time per load", "blocking time per load"],
  [
    ["every script on page load", `${eager.busy.toFixed(0)} ms`, `${eager.blocking.toFixed(0)} ms`],
    ["ads when scrolled into view, chat on click (facade)", `${lazy.busy.toFixed(0)} ms`, `${lazy.blocking.toFixed(0)} ms`],
  ],
);

result([
  `each app installs ${meanInstalled.toFixed(0)} packages on average for ${DIRECT} it declared; package ${popular} reaches ${reach[popular]} of ${APPS} apps (median package ${median}), and its malicious version lands in ${exposure[0]!.n} with ranges and no lockfile, ${exposure[1]!.n} with a daily update bot, ${exposure[2]!.n} with a 3-day release age.`,
  `a compromised CDN file runs for ${runsWithout} of ${THIRD_PARTIES.length} scripts without SRI and ${runsWith} with it (the evergreen ones); lazy loading cuts third-party blocking time from ${eager.blocking.toFixed(0)} to ${lazy.blocking.toFixed(0)} ms a load.`,
]);
