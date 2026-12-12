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

export function simulateEvents(rng: Rng, plugins: Plugin[], events: number, perPluginTasks: boolean) {
  const LONG = 50;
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

export function createAuthority() {
  type Entry = { caps: Set<string>; parent?: object; revoked: boolean };
  const tokens = new WeakMap<object, Entry>();
  const live = (t: object): Entry | undefined => {
    const e = tokens.get(t);
    if (!e) return undefined;
    for (let n: Entry | undefined = e; n; n = n.parent ? tokens.get(n.parent) : undefined) if (n.revoked) return undefined;
    return e;
  };
  const issue = (caps: Iterable<string>, parent?: object) => {
    const t = Object.freeze({});
    tokens.set(t, { caps: new Set(caps), parent, revoked: false });
    return t;
  };
  return {
    mint: (caps: string[]) => issue(caps),
    check: (t: object, cap: string) => live(t)?.caps.has(cap) ?? false,
    attenuate(t: object, caps: string[]) {
      const e = live(t);
      if (!e) throw new Error("revoked or unknown token");
      return issue(caps.filter((c) => e.caps.has(c)), t);
    },
    revoke(t: object) {
      const e = tokens.get(t);
      if (e) e.revoked = true;
    },
  };
}

export function createExtensionHost(contracts: Record<string, string[]>) {
  const parse = (v: string) => v.split(".").map(Number);
  const cmp = (a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
  return {
    load(manifest: { name: string; contract: string; uses: string[] }) {
      const min = parse(manifest.contract.replace(/^\^/, ""));
      const match = Object.keys(contracts)
        .map(parse)
        .filter((v) => v[0] === min[0] && cmp(v, min) >= 0)
        .sort(cmp)
        .at(-1);
      if (!match) return { ok: false, contract: null, missing: [] as string[] };
      const contract = match.join(".");
      const missing = manifest.uses.filter((m) => !contracts[contract]!.includes(m));
      return { ok: missing.length === 0, contract, missing };
    },
  };
}
