import type { Rng } from "../../../lib/rng.js";

export const LAYERS = ["shared", "data", "ui", "feature", "app"] as const;
export type Module = { id: number; name: string; rank: number; feature: number };
export type Graph = { modules: Module[]; imports: number[][] };

export function makeCodebase(rng: Rng): Graph {
  const counts = [20, 20, 20, 40, 4];
  const modules: Module[] = [];
  counts.forEach((n, rank) => {
    for (let i = 0; i < n; i++) {
      const feature = rank === 3 ? Math.floor(i / 5) : -1;
      modules.push({ id: modules.length, name: `${LAYERS[rank]}${feature >= 0 ? `/f${feature}` : ""}/m${modules.length}`, rank, feature });
    }
  });
  const imports = modules.map((m) => {
    const lower = modules.filter((t) => t.rank < m.rank || (m.rank === 0 && t.id < m.id));
    const out = new Set<number>();
    if (lower.length) for (let k = rng.int(m.rank === 0 ? 0 : 2, m.rank === 0 ? 2 : 4); k > 0; k--) out.add(lower[rng.int(0, lower.length - 1)]!.id);
    return [...out];
  });
  return { modules, imports };
}

export function allowed(from: Module, to: Module): boolean {
  if (from.id === to.id) return false;
  if (to.rank < from.rank) return true;
  return to.rank === from.rank && (from.rank !== 3 || from.feature === to.feature);
}

export function reaches(g: Graph, from: number, target: number): boolean {
  const seen = new Set<number>();
  const stack = [from];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...g.imports[id]!);
  }
  return false;
}

export type Check = "none" | "layers" | "layers+cycles";

export function addImport(g: Graph, from: number, to: number, check: Check): "added" | "rejected" | "exists" {
  if (from === to || g.imports[from]!.includes(to)) return "exists";
  if (check !== "none" && !allowed(g.modules[from]!, g.modules[to]!)) return "rejected";
  if (check === "layers+cycles" && reaches(g, to, from)) return "rejected";
  g.imports[from]!.push(to);
  return "added";
}

export function erode(g: Graph, rng: Rng, weeks: number, perWeek: number, shortcutShare: number, check: Check) {
  let rejected = 0;
  for (let w = 0; w < weeks * perWeek; w++) {
    const from = g.modules[rng.int(0, g.modules.length - 1)]!;
    const legal = g.modules.filter((t) => allowed(from, t));
    const pool = rng.next() < shortcutShare || !legal.length ? g.modules : legal;
    if (addImport(g, from.id, pool[rng.int(0, pool.length - 1)]!.id, check) === "rejected") rejected++;
  }
  return rejected;
}

export function violations(g: Graph): number {
  return g.imports.reduce((s, out, i) => s + out.filter((t) => !allowed(g.modules[i]!, g.modules[t]!)).length, 0);
}

// ponytail: one DFS per import, O(e·(n+e)); challenge 1 is the linear-time version
export function modulesInCycles(g: Graph): number {
  return g.modules.filter((m) => g.imports[m.id]!.some((t) => reaches(g, t, m.id))).length;
}

export function blastRadius(g: Graph): number[] {
  return g.modules.map((m) => g.modules.filter((o) => o.id !== m.id && reaches(g, o.id, m.id)).length);
}

export function instability(g: Graph): number[] {
  const fanIn = g.modules.map(() => 0);
  for (const out of g.imports) for (const t of out) fanIn[t]!++;
  return g.modules.map((m) => {
    const ce = g.imports[m.id]!.length;
    return ce + fanIn[m.id]! === 0 ? 0 : ce / (ce + fanIn[m.id]!);
  });
}

export function clone(g: Graph): Graph {
  return { modules: g.modules, imports: g.imports.map((o) => [...o]) };
}

export function stronglyConnected(g: Graph): number[][] {
  const n = g.modules.length;
  const index = new Array<number>(n).fill(-1);
  const low = new Array<number>(n).fill(0);
  const onStack = new Array<boolean>(n).fill(false);
  const stack: number[] = [];
  const out: number[][] = [];
  let next = 0;
  for (let root = 0; root < n; root++) {
    if (index[root] !== -1) continue;
    const work: Array<[number, number]> = [[root, 0]];
    while (work.length) {
      const top = work[work.length - 1]!;
      const [v, i] = top;
      if (i === 0) {
        index[v] = low[v] = next++;
        stack.push(v);
        onStack[v] = true;
      }
      const edges = g.imports[v]!;
      if (i < edges.length) {
        top[1]++;
        const w = edges[i]!;
        if (index[w] === -1) work.push([w, 0]);
        else if (onStack[w]) low[v] = Math.min(low[v]!, index[w]!);
        continue;
      }
      work.pop();
      if (work.length) {
        const parent = work[work.length - 1]![0];
        low[parent] = Math.min(low[parent]!, low[v]!);
      }
      if (low[v] === index[v]) {
        const comp: number[] = [];
        let w: number;
        do {
          w = stack.pop()!;
          onStack[w] = false;
          comp.push(w);
        } while (w !== v);
        if (comp.length > 1 || g.imports[v]!.includes(v)) out.push(comp.sort((a, b) => a - b));
      }
    }
  }
  return out.sort((a, b) => a[0]! - b[0]!);
}

export function ratchet(baseline: string[] | null, g: Graph) {
  const now = g.imports.flatMap((out, i) =>
    out.filter((t) => !allowed(g.modules[i]!, g.modules[t]!)).map((t) => `${g.modules[i]!.name} -> ${g.modules[t]!.name}`),
  ).sort();
  if (!baseline) return { newViolations: [], fixed: [], baseline: now };
  const current = new Set(now);
  const known = new Set(baseline);
  return {
    newViolations: now.filter((v) => !known.has(v)),
    fixed: baseline.filter((v) => !current.has(v)),
    baseline: baseline.filter((v) => current.has(v)),
  };
}
