export type Import = { from: string; names: string[]; reexport?: boolean };
export type Mod = { id: string; size: number; exports: string[]; sideEffects: boolean; imports: Import[] };
export type Bundle = { reached: string[]; included: string[]; bytes: number };

export function bundle(mods: Mod[], entry: string): Bundle {
  const byId = new Map(mods.map((m) => [m.id, m]));
  const used = new Map<string, Set<string>>();
  const reached = new Set<string>();
  const included = new Set<string>();
  const visit = (id: string, names: string[]) => {
    const m = byId.get(id);
    if (!m) throw new Error(`unresolved import ${id}`);
    const seen = used.get(id) ?? new Set<string>();
    used.set(id, seen);
    const fresh = names.filter((n) => !seen.has(n));
    for (const n of fresh) seen.add(n);
    const first = !reached.has(id);
    reached.add(id);
    if (!included.has(id) && (id === entry || m.sideEffects || fresh.some((n) => m.exports.includes(n)))) {
      included.add(id);
      for (const imp of m.imports) if (!imp.reexport) visit(imp.from, imp.names);
    }
    for (const imp of m.imports) {
      if (!imp.reexport) continue;
      const fwd = fresh.filter((n) => imp.names.includes(n));
      if (first || fwd.length) visit(imp.from, fwd);
    }
  };
  visit(entry, []);
  const ids = [...included];
  return { reached: [...reached], included: ids, bytes: ids.reduce((s, id) => s + byId.get(id)!.size, 0) };
}

export type SideEffectsField = boolean | string[];

export function makeLibrary(components: string[], size: number, field: SideEffectsField, extra: Mod[] = []): Mod[] {
  const flag = (id: string) => (Array.isArray(field) ? field.includes(id) : field);
  const files = components.map((c) => ({ id: `ui/${c.toLowerCase()}`, size, exports: [c], sideEffects: flag(`ui/${c.toLowerCase()}`), imports: [] }));
  const own = extra.map((m) => ({ ...m, sideEffects: flag(m.id) && m.sideEffects }));
  const barrel: Mod = {
    id: "ui",
    size: 300,
    exports: [],
    sideEffects: flag("ui"),
    imports: components.map((c) => ({ from: `ui/${c.toLowerCase()}`, names: [c], reexport: true })),
  };
  return [barrel, ...files, ...own];
}

export function app(imports: Import[], size = 2_000): Mod {
  return { id: "app", size, exports: [], sideEffects: true, imports };
}

export type ExportsMap = Record<string, string>;

export function resolveEntry(map: ExportsMap, condition: "import" | "require"): string {
  for (const [key, file] of Object.entries(map)) if (key === condition || key === "default") return file;
  throw new Error(`no export for ${condition}`);
}

export function instances(map: ExportsMap, importers: Array<"import" | "require">, wraps: Record<string, string> = {}): number {
  return new Set(importers.map((c) => {
    const file = resolveEntry(map, c);
    return wraps[file] ?? file;
  })).size;
}

export function evaluationOrder(mods: Mod[], entry: string): { order: string[]; backEdges: [string, string][] } {
  const byId = new Map(mods.map((m) => [m.id, m]));
  const order: string[] = [];
  const backEdges: [string, string][] = [];
  const state = new Map<string, "active" | "done">();
  const visit = (id: string) => {
    state.set(id, "active");
    for (const { from } of byId.get(id)!.imports) {
      const s = state.get(from);
      if (s === "active") backEdges.push([id, from]);
      else if (!s) visit(from);
    }
    state.set(id, "done");
    order.push(id);
  };
  visit(entry);
  return { order, backEdges };
}

export type Stmt = { declares?: string; uses: string[]; pure: boolean };

export function shake(stmts: Stmt[], usedExports: string[]): number[] {
  const kept = new Set<number>();
  const need = [...usedExports];
  const want = (i: number) => {
    if (kept.has(i)) return;
    kept.add(i);
    need.push(...stmts[i]!.uses);
  };
  stmts.forEach((s, i) => !s.pure && want(i));
  const seen = new Set<string>();
  while (need.length) {
    const name = need.pop()!;
    if (seen.has(name)) continue;
    seen.add(name);
    stmts.forEach((s, i) => s.declares === name && want(i));
  }
  return [...kept].sort((a, b) => a - b);
}
