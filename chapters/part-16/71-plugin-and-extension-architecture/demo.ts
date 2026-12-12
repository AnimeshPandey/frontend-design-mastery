import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { makePlugins, runPlugins, simulateEvents } from "./plugin-and-extension-architecture.js";

const PLUGINS = 20;
const COMPROMISED = [4, 11];
const SLOW = 13;
const EVENTS = 1_000;
const plugins = makePlugins(mulberry32(71), PLUGINS, COMPROMISED, SLOW);

section(`MODEL: an editor with ${PLUGINS} plugins; plugins ${COMPROMISED.join(" and ")} are compromised, plugin ${SLOW} sometimes blocks for 120–300 ms`);
section("[1/2] Calls to capabilities a plugin was never granted (clipboard, storage, network)");
const designs = (["shared host object", "capability facade"] as const).map((d) => ({ d, ...runPlugins(plugins, d) }));
table(["design", "plugins able to call a privileged API", "calls outside the grant", "calls that succeeded"], designs.map((x) => [x.d, `${x.canReachPrivileged} of ${PLUGINS}`, x.outside, x.succeeded]));

const modes = [
  { name: "every plugin's hook in one task", r: simulateEvents(mulberry32(7_100), plugins, EVENTS, false) },
  { name: "one task per plugin hook, timed per plugin", r: simulateEvents(mulberry32(7_100), plugins, EVENTS, true) },
];
section(`[2/2] ${EVENTS} editor events, each running all ${PLUGINS} plugins' hooks on the main thread`);
table(
  ["scheduling", "long tasks", "blocking time", "longest task", "blamed plugin", "its share of blocking"],
  modes.map(({ name, r }) => [name, r.longTasks, `${r.blocking} ms`, `${r.longest} ms`, r.top < 0 ? "unknown (all 20)" : `plugin ${r.top}`, r.top < 0 ? "-" : `${(r.topShare * 100).toFixed(1)}%`]),
);

const [shared, facade] = designs;
const [one, per] = modes.map((m) => m.r);
result([
  `a shared host object lets ${shared!.canReachPrivileged} of ${PLUGINS} plugins call clipboard, storage or network and ${shared!.succeeded} of ${shared!.outside} ungranted calls succeed; a capability facade: ${facade!.canReachPrivileged} plugins, ${facade!.succeeded} calls.`,
  `in one task per event the ${one!.longTasks} long tasks blame all ${PLUGINS} plugins; timed per plugin, plugin ${per!.top} gets ${(per!.topShare * 100).toFixed(1)}% of ${per!.blocking} ms blocking (${one!.blocking} ms when bundled).`,
]);
