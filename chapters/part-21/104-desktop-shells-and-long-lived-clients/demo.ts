import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { HANDLERS, MEMORY, SHELLS, UPDATES, exposure, memory, payloads, restartRates, updates } from "./desktop-shells-and-long-lived-clients.js";

section(`MODEL: a team-chat desktop app; the main process has ${HANDLERS.length} IPC handlers, the UI needs ${HANDLERS.filter((h) => h.neededByUi).length}; 20,000 installs that restart daily (40%), weekly (40%) or every 45 days (20%)`);

section("[1/3] An injected script in the renderer: what it can call, and which of 200 payload goals it reaches");
const ps = payloads(mulberry32(104), 200);
const ex = SHELLS.map((how) => ({ how, ...exposure(how) }));
table(
  ["renderer setup", "IPC channels the script can call", "of them touching files, programs, network or secrets", "payload goals reached"],
  ex.map((e) => [e.how, e.how === SHELLS[0] ? "all, and Node.js itself" : e.callable.length, e.how === SHELLS[0] ? "all" : e.dangerous.length, `${ps.filter((g) => e.goals.includes(g)).length} of 200`]),
);

section("[2/3] Updates: a release every 14 days; a restart prompt is accepted on 8% of days; measured over days 90-180");
const rates = restartRates(mulberry32(1040), 20_000);
const up = UPDATES.map((how) => ({ how, ...updates(mulberry32(1041), rates, how) }));
table(
  ["update policy", "share on the latest version", "oldest version seen", "versions the API must support for 99.5%", "forced updates per 1,000 installs a month"],
  up.map((u) => [u.how, `${(u.latestShare * 100).toFixed(1)}%`, `${u.maxBehind} releases behind`, u.supportFor995, u.forcedPer1000.toFixed(1)]),
);

section("[3/3] Memory over 30 days: 1-4 workspaces, leaks averaging 6 MB per workspace per active hour, renderer crash at 4 GB");
const mem = MEMORY.map((how) => ({ how, ...memory(mulberry32(1042), rates, how, 30) }));
table(
  ["memory policy", "peak memory, 95th percentile", "crashes per 1,000 installs a month", "reloads while idle per install a month"],
  mem.map((m) => [m.how, `${(m.peakP95 / 1024).toFixed(2)} GB`, m.crashesPer1000.toFixed(1), m.idleReloads.toFixed(1)]),
);

result([
  `exposing ipcRenderer let an injected script call all ${ex[1]!.callable.length} handlers and reach ${ps.filter((g) => ex[1]!.goals.includes(g)).length} of 200 goals; one function per needed channel cut that to ${ps.filter((g) => ex[2]!.goals.includes(g)).length}, and validating arguments and sender to ${ps.filter((g) => ex[3]!.goals.includes(g)).length}`,
  `installing on restart left ${(up[0]!.latestShare * 100).toFixed(1)}% on the latest version and clients ${up[0]!.maxBehind} releases behind; asking to restart raised that to ${(up[1]!.latestShare * 100).toFixed(1)}%, and blocking versions over 2 behind cut the API's support window to ${up[2]!.supportFor995} versions at ${up[2]!.forcedPer1000.toFixed(1)} forced updates per 1,000 installs a month`,
  `never reloading crashed ${mem[0]!.crashesPer1000.toFixed(1)} times per 1,000 installs a month; reloading while idle cut that to ${mem[1]!.crashesPer1000.toFixed(1)}, and discarding hidden workspaces cut idle reloads from ${mem[1]!.idleReloads.toFixed(1)} to ${mem[2]!.idleReloads.toFixed(1)} a month and peak memory from ${(mem[1]!.peakP95 / 1024).toFixed(2)} GB to ${(mem[2]!.peakP95 / 1024).toFixed(2)} GB`,
]);
