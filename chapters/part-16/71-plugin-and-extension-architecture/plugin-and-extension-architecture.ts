import type { Rng } from "../../../lib/rng.js";

export const CAPABILITIES = ["document.read", "document.write", "ui.panel", "clipboard", "storage", "network"] as const;
export type Capability = (typeof CAPABILITIES)[number];
export const PRIVILEGED: Capability[] = ["clipboard", "storage", "network"];

export type HostApi = Partial<Record<Capability, () => string>>;

export function createHost(log: string[]): Required<HostApi> {
  const api = {} as Required<HostApi>;
  for (const cap of CAPABILITIES) api[cap] = () => (log.push(cap), `${cap} ok`);
  return api;
}

export function capabilityFacade(host: Required<HostApi>, grants: Capability[]): HostApi {
  return Object.freeze(Object.fromEntries(grants.map((g) => [g, () => host[g]()])));
}

export type Plugin = { id: number; grants: Capability[]; compromised: boolean; cost: (rng: Rng) => number };

export function makePlugins(rng: Rng, n: number, compromised: number[], slow: number): Plugin[] {
  return Array.from({ length: n }, (_, id) => {
    const grants = new Set<Capability>(["document.read"]);
    for (let k = rng.int(0, 2); k > 0; k--) grants.add(CAPABILITIES[rng.int(1, CAPABILITIES.length - 1)]!);
    const cost = id === slow ? (r: Rng) => (r.next() < 0.05 ? r.int(120, 300) : r.int(1, 2)) : (r: Rng) => r.int(1, 2);
    return { id, grants: [...grants], compromised: compromised.includes(id), cost };
  });
}

export function attempts(p: Plugin): Capability[] {
  return p.compromised ? [...p.grants, ...PRIVILEGED.filter((c) => !p.grants.includes(c))] : p.grants;
}

export function runPlugins(plugins: Plugin[], design: "shared host object" | "capability facade") {
  let outside = 0;
  let succeeded = 0;
  let canReachPrivileged = 0;
  for (const p of plugins) {
    const log: string[] = [];
    const host = createHost(log);
    const api: HostApi = design === "shared host object" ? host : capabilityFacade(host, p.grants);
    if (PRIVILEGED.some((c) => api[c])) canReachPrivileged++;
    for (const cap of attempts(p)) {
      const call = api[cap];
      const granted = p.grants.includes(cap);
      if (!granted) outside++;
      if (call && !granted) (call(), succeeded++);
    }
  }
  return { outside, succeeded, canReachPrivileged };
}

export const LONG_TASK_MS = 50;

export function simulateEvents(rng: Rng, plugins: Plugin[], events: number, perPluginTasks: boolean) {
  const LONG = LONG_TASK_MS;
  let longTasks = 0;
  let blocking = 0;
  let longest = 0;
  const byPlugin = plugins.map(() => 0);
  for (let e = 0; e < events; e++) {
    const costs = plugins.map((p) => p.cost(rng));
    const tasks = perPluginTasks ? costs.map((c, id) => ({ c, id })) : [{ c: costs.reduce((a, b) => a + b, 0), id: -1 }];
    for (const t of tasks) {
      longest = Math.max(longest, t.c);
      if (t.c <= LONG) continue;
      longTasks++;
      blocking += t.c - LONG;
      if (t.id >= 0) byPlugin[t.id]! += t.c - LONG;
    }
  }
  const top = byPlugin.indexOf(Math.max(...byPlugin));
  return { longTasks, blocking, longest, top: perPluginTasks ? top : -1, topShare: perPluginTasks && blocking ? byPlugin[top]! / blocking : 0 };
}

export const BOOT_MS = 300;
export const ACTIVATION_MS = [10, 150] as const;

export type ActivationProfile = { cost: number; event: number | null };

// A fifth of plugins serve the file opened at launch; two in five more see a command later.
export function activationSession(rng: Rng, n: number): ActivationProfile[] {
  return Array.from({ length: n }, () => {
    const cost = rng.int(...ACTIVATION_MS);
    const r = rng.next();
    return { cost, event: r < 0.2 ? 0 : r < 0.6 ? rng.int(1_000, 600_000) : null };
  });
}

export const ACTIVATION = [
  { how: 'all at startup ("*")', kind: "eager" },
  { how: "on its activation event, run during boot", kind: "event" },
  { how: "on its activation event, after first paint", kind: "paintFirst" },
  { how: "on its event, the rest after first paint (onStartupFinished)", kind: "afterStartup" },
] as const;
export type ActivationPolicy = (typeof ACTIVATION)[number];

export function activationRun(plugins: ActivationProfile[], a: ActivationPolicy) {
  const activeAt = new Map<number, number>();
  let t = BOOT_MS;
  let painted = false;
  let longTasks = 0;
  const activate = (id: number) => {
    if (activeAt.has(id)) return;
    t += plugins[id]!.cost;
    activeAt.set(id, t);
    if (painted && plugins[id]!.cost > LONG_TASK_MS) longTasks++;
  };
  const ids = plugins.map((_, id) => id);
  const at = (id: number) => plugins[id]!.event!;
  const onFile = ids.filter((id) => plugins[id]!.event === 0);
  if (a.kind === "eager") ids.forEach(activate);
  if (a.kind === "event") onFile.forEach(activate);
  const firstPaint = t;
  painted = true;
  const events = ids.filter((id) => plugins[id]!.event !== null).sort((x, y) => at(x) - at(y));
  const queue = a.kind === "afterStartup" ? [...ids] : [];
  for (let i = 0; i < events.length || queue.length > 0; ) {
    if (i < events.length && at(events[i]!) <= t) activate(events[i++]!);
    else if (queue.length > 0) activate(queue.shift()!);
    else t = at(events[i]!);
  }
  const waits = events.filter((id) => at(id) > 0).map((id) => Math.max(0, activeAt.get(id)! - at(id)));
  return {
    firstPaint,
    fileReady: Math.max(firstPaint, ...onFile.map((id) => activeAt.get(id)!)),
    activated: activeAt.size,
    activationMs: [...activeAt.keys()].reduce((s, id) => s + plugins[id]!.cost, 0),
    longTasks,
    slowestCommand: Math.max(0, ...waits),
  };
}
