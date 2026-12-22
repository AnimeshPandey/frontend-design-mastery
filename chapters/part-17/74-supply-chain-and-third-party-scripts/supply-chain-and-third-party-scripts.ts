import { createHash } from "node:crypto";
import type { Rng } from "../../../lib/rng.js";

export function makeEcosystem(rng: Rng, packages: number) {
  const deps: number[][] = [];
  const weight: number[] = [];
  for (let p = 0; p < packages; p++) {
    const mine = new Set<number>();
    const total = weight.reduce((a, b) => a + b, 0);
    for (let k = p === 0 ? 0 : rng.int(0, 4); k > 0; k--) {
      let r = rng.next() * total;
      let pick = 0;
      while (r >= weight[pick]!) r -= weight[pick++]!;
      mine.add(pick);
    }
    deps.push([...mine]);
    weight.push(1);
    for (const d of mine) weight[d]! += 1;
  }
  return deps;
}

export function closure(deps: number[][], roots: number[]): Set<number> {
  const seen = new Set<number>();
  const stack = [...roots];
  while (stack.length) {
    const p = stack.pop()!;
    if (seen.has(p)) continue;
    seen.add(p);
    stack.push(...deps[p]!);
  }
  return seen;
}

export function makeApps(rng: Rng, deps: number[][], apps: number, direct: number) {
  return Array.from({ length: apps }, () => {
    const roots = new Set<number>();
    while (roots.size < direct) roots.add(rng.int(0, deps.length - 1));
    return closure(deps, [...roots]);
  });
}

export type InstallPolicy = "version ranges, no lockfile" | "lockfile, update bot merges daily" | "lockfile, 3-day minimum release age";

export function exposedApps(rng: Rng, installs: Set<number>[], bad: number, policy: InstallPolicy, windowHours: number) {
  let exposed = 0;
  for (const app of installs) {
    if (!app.has(bad)) continue;
    const buildsPerDay = rng.int(2, 20);
    const updateHour = rng.int(0, 23);
    const builtInWindow = rng.next() < 1 - (1 - windowHours / 24) ** buildsPerDay;
    if (policy === "version ranges, no lockfile" && builtInWindow) exposed++;
    if (policy === "lockfile, update bot merges daily" && updateHour < windowHours) exposed++;
  }
  return exposed;
}

export const sri = (body: string, alg: "sha256" | "sha384" | "sha512" = "sha384") => `${alg}-${createHash(alg).update(body).digest("base64")}`;

export type ThirdParty = { name: string; evergreen: boolean; cost: number; reach: number };

export const THIRD_PARTIES: ThirdParty[] = [
  { name: "tag manager", evergreen: true, cost: 120, reach: 1 },
  { name: "analytics", evergreen: false, cost: 60, reach: 1 },
  { name: "A/B testing", evergreen: false, cost: 90, reach: 1 },
  { name: "consent banner", evergreen: false, cost: 40, reach: 1 },
  { name: "ads", evergreen: false, cost: 250, reach: 0.6 },
  { name: "chat widget", evergreen: true, cost: 300, reach: 0.05 },
];

export function tamperedRuns(compromised: string, withSri: boolean) {
  const shipped = new Map(THIRD_PARTIES.map((t) => [t.name, `/* ${t.name} v1 */`]));
  return THIRD_PARTIES.filter((t) => {
    const served = t.name === compromised ? `${shipped.get(t.name)} exfiltrate(document.cookie)` : shipped.get(t.name)!;
    const pinned = withSri && !t.evergreen ? sri(shipped.get(t.name)!) : undefined;
    const runs = pinned === undefined || sri(served) === pinned;
    return runs && served !== shipped.get(t.name);
  }).length;
}

export function mainThread(rng: Rng, loads: number, lazy: boolean) {
  let busy = 0;
  let blocking = 0;
  for (let i = 0; i < loads; i++) {
    for (const t of THIRD_PARTIES) {
      if (lazy && rng.next() >= t.reach) continue;
      const ms = Math.round(t.cost * (0.7 + 0.6 * rng.next()));
      busy += ms;
      blocking += Math.max(0, ms - 50);
    }
  }
  return { busy: busy / loads, blocking: blocking / loads };
}

export function verifyIntegrity(body: string, integrity: string): boolean {
  const order = ["sha256", "sha384", "sha512"] as const;
  const items = integrity
    .split(/\s+/)
    .map((token) => token.split("?")[0]!.match(/^(sha256|sha384|sha512)-(.+)$/))
    .filter((m): m is RegExpMatchArray => m !== null);
  if (items.length === 0) return true;
  const strongest = order.filter((a) => items.some((m) => m[1] === a)).at(-1)!;
  return items.some((m) => m[1] === strongest && sri(body, strongest) === `${strongest}-${m[2]}`);
}

type Registries = { private: Record<string, string[]>; public: Record<string, string[]> };

export function createResolver(opts: { privateScopes: string[]; privateNames: string[]; registries: Registries }) {
  const parse = (v: string) => v.split(".").map(Number);
  const cmp = (a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
  return (name: string, range: string) => {
    const internal = opts.privateNames.includes(name) || opts.privateScopes.some((s) => name.startsWith(`${s}/`));
    const registry = internal ? "private" : "public";
    const min = parse(range.replace(/^\^/, ""));
    const best = (opts.registries[registry][name] ?? [])
      .map(parse)
      .filter((v) => v[0] === min[0] && cmp(v, min) >= 0)
      .sort(cmp)
      .at(-1);
    return best ? { registry, version: best.join(".") } : null;
  };
}
