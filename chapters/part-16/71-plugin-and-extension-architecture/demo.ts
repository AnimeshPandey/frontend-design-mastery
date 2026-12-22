import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ACTIVATION, ACTIVATION_MS, activationRun, activationSession, makePlugins, runPlugins, simulateEvents } from "./plugin-and-extension-architecture.js";

const PLUGINS = 20;
const COMPROMISED = [4, 11];
const SLOW = 13;
const EVENTS = 1_000;
const plugins = makePlugins(mulberry32(71), PLUGINS, COMPROMISED, SLOW);

section(`MODEL: an editor with ${PLUGINS} plugins; plugins ${COMPROMISED.join(" and ")} are compromised, plugin ${SLOW} sometimes blocks for 120–300 ms`);
section("[1/3] Calls to capabilities a plugin was never granted (clipboard, storage, network)");
const designs = (["shared host object", "capability facade"] as const).map((d) => ({ d, ...runPlugins(plugins, d) }));
table(["design", "plugins able to call a privileged API", "calls outside the grant", "calls that succeeded"], designs.map((x) => [x.d, `${x.canReachPrivileged} of ${PLUGINS}`, x.outside, x.succeeded]));

const modes = [
  { name: "every plugin's hook in one task", r: simulateEvents(mulberry32(7_100), plugins, EVENTS, false) },
  { name: "one task per plugin hook, timed per plugin", r: simulateEvents(mulberry32(7_100), plugins, EVENTS, true) },
];
section(`[2/3] ${EVENTS} editor events, each running all ${PLUGINS} plugins' hooks on the main thread`);
table(
  ["scheduling", "long tasks", "blocking time", "longest task", "blamed plugin", "its share of blocking"],
  modes.map(({ name, r }) => [name, r.longTasks, `${r.blocking} ms`, `${r.longest} ms`, r.top < 0 ? "unknown (all 20)" : `plugin ${r.top}`, r.top < 0 ? "-" : `${(r.topShare * 100).toFixed(1)}%`]),
);

const session = activationSession(mulberry32(71), PLUGINS);
const onFile = session.filter((p) => p.event === 0).length;
const commanded = session.filter((p) => p.event !== null && p.event > 0).length;
section(`[3/3] When to activate ${PLUGINS} plugins: ${onFile} serve the file opened at launch, ${commanded} see a command later, ${PLUGINS - onFile - commanded} go unused; each activation is one main-thread task of ${ACTIVATION_MS[0]}–${ACTIVATION_MS[1]} ms`);
const runs = ACTIVATION.map((a) => ({ how: a.how, ...activationRun(session, a) }));
table(
  ["activation", "first paint", "file fully ready", "plugins activated", "activation work", "long tasks after paint", "slowest command wait"],
  runs.map((r) => [r.how, `${r.firstPaint} ms`, `${r.fileReady} ms`, `${r.activated} of ${PLUGINS}`, `${r.activationMs} ms`, r.longTasks, `${r.slowestCommand} ms`]),
);

const [shared, facade] = designs;
const [one, per] = modes.map((m) => m.r);
result([
  `a shared host object lets ${shared!.canReachPrivileged} of ${PLUGINS} plugins call clipboard, storage or network and ${shared!.succeeded} of ${shared!.outside} ungranted calls succeed; a capability facade: ${facade!.canReachPrivileged} plugins, ${facade!.succeeded} calls.`,
  `in one task per event the ${one!.longTasks} long tasks blame all ${PLUGINS} plugins; timed per plugin, plugin ${per!.top} gets ${(per!.topShare * 100).toFixed(1)}% of ${per!.blocking} ms blocking (${one!.blocking} ms when bundled).`,
  `activation: all at startup paints at ${runs[0]!.firstPaint} ms; on each event after first paint, ${runs[2]!.firstPaint} ms with ${runs[2]!.activated} of ${PLUGINS} activated, but a command waits up to ${runs[2]!.slowestCommand} ms; onStartupFinished removes that wait for ${runs[3]!.longTasks} long tasks after paint.`,
]);
