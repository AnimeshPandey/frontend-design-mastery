import type { Rng } from "../../../lib/rng.js";

export type Pkg = { id: number; name: string; deps: number[]; seconds: number };
export type Change = { pkg: number; api: boolean };

const LAYERS = [
  ["utils", 10],
  ["lib", 20],
  ["feature", 20],
  ["app", 10],
] as const;

export function makeWorkspace(rng: Rng): Pkg[] {
  const pkgs: Pkg[] = [];
  let start = 0;
  for (const [layer, count] of LAYERS) {
    for (let i = 0; i < count; i++) {
      const id = pkgs.length;
      const deps = new Set<number>();
      if (start > 0) for (let k = rng.int(1, 3); k > 0; k--) deps.add(rng.int(0, start - 1));
      pkgs.push({ id, name: `${layer}-${id}`, deps: [...deps].sort((a, b) => a - b), seconds: rng.int(5, 60) });
    }
    start = pkgs.length;
  }
  return pkgs;
}

export function dependents(pkgs: Pkg[]): number[][] {
  const out: number[][] = pkgs.map(() => []);
  for (const p of pkgs) for (const d of p.deps) out[d]!.push(p.id);
  return out;
}

export function affected(pkgs: Pkg[], changed: number[]): Set<number> {
  const rev = dependents(pkgs);
  const seen = new Set<number>();
  const stack = [...changed];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...rev[id]!);
  }
  return seen;
}

// ponytail: an API change reaches direct dependents only; re-exported types would go further
export function apiAffected(pkgs: Pkg[], changes: Change[]): Set<number> {
  const rev = dependents(pkgs);
  const out = new Set(changes.map((c) => c.pkg));
  for (const c of changes) if (c.api) for (const d of rev[c.pkg]!) out.add(d);
  return out;
}

export function criticalPath(pkgs: Pkg[], set: Set<number>): number {
  const finish = new Map<number, number>();
  for (const p of pkgs) {
    if (!set.has(p.id)) continue;
    const ready = Math.max(0, ...p.deps.map((d) => finish.get(d) ?? 0));
    finish.set(p.id, ready + p.seconds);
  }
  return Math.max(0, ...finish.values());
}

export function makespan(pkgs: Pkg[], set: Set<number>, workers: number): number {
  const finish = new Map<number, number>();
  const free: number[] = Array(workers).fill(0);
  // ponytail: id order on the earliest-free worker; challenge 2 schedules by critical path
  for (const p of pkgs) {
    if (!set.has(p.id)) continue;
    const w = free.indexOf(Math.min(...free));
    const start = Math.max(free[w]!, ...p.deps.map((d) => finish.get(d) ?? 0));
    finish.set(p.id, start + p.seconds);
    free[w] = start + p.seconds;
  }
  return Math.max(0, ...finish.values());
}

export function randomCommit(rng: Rng, n: number, apiShare: number): Change[] {
  const touched = new Set<number>();
  for (let k = rng.int(1, 3); k > 0; k--) touched.add(rng.int(0, n - 1));
  return [...touched].map((pkg) => ({ pkg, api: rng.next() < apiShare }));
}

export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

export function taskKeys(pkgs: Pkg[], sources: string[], apis?: string[]): string[] {
  const keys: string[] = [];
  for (const p of pkgs) {
    const inputs = p.deps.map((d) => (apis ? fnv1a(apis[d]!) : keys[d]!));
    keys[p.id] = fnv1a([sources[p.id]!, ...inputs].join("|"));
  }
  return keys;
}

export function schedule(pkgs: Pkg[], set: Set<number>, workers: number): number {
  const rev = dependents(pkgs);
  const level = new Map<number, number>();
  for (const p of [...pkgs].reverse()) {
    if (!set.has(p.id)) continue;
    level.set(p.id, p.seconds + Math.max(0, ...rev[p.id]!.filter((d) => set.has(d)).map((d) => level.get(d)!)));
  }
  const waiting = new Map([...set].map((id) => [id, pkgs[id]!.deps.filter((d) => set.has(d)).length]));
  const ready = [...set].filter((id) => waiting.get(id) === 0);
  const running: Array<{ id: number; end: number }> = [];
  let now = 0;
  while (ready.length || running.length) {
    ready.sort((a, b) => level.get(b)! - level.get(a)! || a - b);
    while (running.length < workers && ready.length) {
      const id = ready.shift()!;
      running.push({ id, end: now + pkgs[id]!.seconds });
    }
    running.sort((a, b) => a.end - b.end);
    const done = running.shift()!;
    now = done.end;
    for (const d of rev[done.id]!) {
      if (!set.has(d)) continue;
      waiting.set(d, waiting.get(d)! - 1);
      if (waiting.get(d) === 0) ready.push(d);
    }
  }
  return now;
}
