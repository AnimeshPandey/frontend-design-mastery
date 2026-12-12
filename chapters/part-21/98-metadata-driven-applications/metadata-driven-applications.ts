import type { Rng } from "../../../lib/rng.js";

export const WIDGETS = [
  { type: "text", since: 0, fallback: "" },
  { type: "number", since: 0, fallback: "" },
  { type: "date", since: 0, fallback: "" },
  { type: "picklist", since: 0, fallback: "" },
  { type: "lookup", since: 0, fallback: "" },
  { type: "currency", since: 0, fallback: "" },
  { type: "rich-text", since: 1, fallback: "text" },
  { type: "rating", since: 3, fallback: "number" },
  { type: "geo", since: 5, fallback: "text" },
  { type: "signature", since: 7, fallback: "text" },
  { type: "formula", since: 9, fallback: "text" },
  { type: "multi-currency", since: 11, fallback: "currency" },
] as const;
export const RELEASE_DAYS = 14;
export const release = (day: number) => Math.max(0, Math.floor(day / RELEASE_DAYS));

export type Field = { day: number; widget: number; filled: boolean };
export function fields(rng: Rng, n: number, days: number): Field[] {
  return Array.from({ length: n }, () => {
    const day = rng.int(0, days - 1);
    const shipped = WIDGETS.flatMap((w, i) => (w.since <= release(day) ? [i] : []));
    return { day, widget: rng.next() < 0.3 ? shipped.at(-1)! : shipped[rng.int(0, shipped.length - 1)]!, filled: rng.next() < 0.6 };
  }).sort((a, b) => a.day - b.day);
}

export type Client = { day: number; release: number; mobile: boolean };
export function clients(rng: Rng, n: number, days: number): Client[] {
  return Array.from({ length: n }, () => {
    const day = rng.int(0, days - 1);
    const mobile = rng.next() < 0.3;
    const lag = mobile ? rng.int(0, 60) : rng.next() < 0.8 ? 0 : rng.int(1, 10);
    return { day, release: release(day - lag), mobile };
  });
}

export const POLICIES = ["fail the screen", "skip unknown fields, save the whole record", "skip unknown fields, save changed fields", "negotiate capabilities, fall back"] as const;
export type Policy = (typeof POLICIES)[number];

export function open(fs: Field[], c: Client, policy: Policy): { broken: boolean; hidden: number; wiped: number; fallback: number } {
  const unknown = fs.filter((f) => f.day <= c.day && WIDGETS[f.widget]!.since > c.release);
  if (policy === "fail the screen") return { broken: unknown.length > 0, hidden: 0, wiped: 0, fallback: 0 };
  if (policy === "negotiate capabilities, fall back") return { broken: false, hidden: 0, wiped: 0, fallback: unknown.length };
  const wiped = policy === "skip unknown fields, save the whole record" ? unknown.filter((f) => f.filled).length : 0;
  return { broken: false, hidden: unknown.length, wiped, fallback: 0 };
}

export type Rule = { id: number; kind: "computed" | "visible" | "required"; target: number; reads: number[] };

export function form(rng: Rng, n: number): Rule[] {
  const rules: Rule[] = [];
  for (let i = 1; i < n; i++) {
    const reads = () => [...new Set(Array.from({ length: rng.int(1, 3) }, () => rng.int(Math.max(0, i - 40), i - 1)))];
    if (rng.next() < 0.3) rules.push({ id: rules.length, kind: "computed", target: i, reads: reads() });
    if (rng.next() < 0.6) rules.push({ id: rules.length, kind: "visible", target: i, reads: reads() });
    if (rng.next() < 0.3) rules.push({ id: rules.length, kind: "required", target: i, reads: reads() });
  }
  return rules;
}

function evaluate(rules: Rule[], vals: number[], out: number[], pick: (r: Rule) => boolean, dirty?: Set<number>): number {
  let n = 0;
  for (const r of rules) {
    if (!pick(r)) continue;
    n++;
    const v = r.reads.reduce((s, f) => s + vals[f]!, r.id) % 7;
    out[r.id] = v;
    if (r.kind === "computed") {
      vals[r.target] = v;
      dirty?.add(r.target);
    }
  }
  return n;
}

export const UPDATES = ["re-evaluate every rule", "re-evaluate rules that read the edited field", "follow the dependency graph"] as const;
export type Update = (typeof UPDATES)[number];
export const RULE_MS = 0.02;

export function typing(rules: Rule[], start: number[], edits: [number, number][], how: Update): { evals: number; stale: number } {
  const vals = [...start];
  const truth = [...start];
  const out: number[] = [];
  const want: number[] = [];
  evaluate(rules, vals, out, () => true);
  evaluate(rules, truth, want, () => true);
  let evals = 0;
  let stale = 0;
  for (const [f, v] of edits) {
    vals[f] = v;
    truth[f] = v;
    evaluate(rules, truth, want, () => true);
    if (how === "re-evaluate every rule") evals += evaluate(rules, vals, out, () => true);
    else if (how === "re-evaluate rules that read the edited field") evals += evaluate(rules, vals, out, (r) => r.reads.includes(f));
    else {
      const dirty = new Set([f]);
      evals += evaluate(rules, vals, out, (r) => r.reads.some((x) => dirty.has(x)), dirty);
    }
    if (out.some((x, i) => x !== want[i]) || vals.some((x, i) => x !== truth[i])) {
      stale++;
      vals.splice(0, vals.length, ...truth);
      out.splice(0, out.length, ...want);
    }
  }
  return { evals: evals / edits.length, stale };
}

export function keystrokes(rng: Rng, rules: Rule[], n: number, count: number): { start: number[]; edits: [number, number][] } {
  const computed = new Set(rules.filter((r) => r.kind === "computed").map((r) => r.target));
  const inputs = Array.from({ length: n }, (_, i) => i).filter((i) => !computed.has(i));
  return { start: Array.from({ length: n }, () => rng.int(0, 9)), edits: Array.from({ length: count }, () => [inputs[rng.int(0, inputs.length - 1)]!, rng.int(0, 9)]) };
}

export const RECORD_TYPES = 8;
export const PROFILES = 12;
export type NewField = { types: number[]; profiles: number[] };

const subset = (rng: Rng, size: number, k: number) => {
  const all = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all.slice(0, k).sort((a, b) => a - b);
};

export function additions(rng: Rng, n: number): NewField[] {
  return Array.from({ length: n }, () => ({
    types: subset(rng, RECORD_TYPES, rng.next() < 0.3 ? RECORD_TYPES : rng.int(1, RECORD_TYPES - 1)),
    profiles: subset(rng, PROFILES, rng.next() < 0.4 ? PROFILES : rng.int(1, PROFILES - 1)),
  }));
}

export const LAYOUTS = ["a layout per record type and profile", "a layout per record type, visibility rules", "one layout, visibility rules"] as const;
export type Layouts = (typeof LAYOUTS)[number];

export function layoutCost(adds: NewField[], how: Layouts): { layouts: number; edits: number; rulesPerRender: number } {
  const rulesOn = Array.from({ length: RECORD_TYPES }, () => 0);
  let edits = 0;
  for (const f of adds) {
    const allP = f.profiles.length === PROFILES;
    const allT = f.types.length === RECORD_TYPES;
    if (how === "a layout per record type and profile") edits += f.types.length * f.profiles.length;
    else if (how === "a layout per record type, visibility rules") {
      edits += f.types.length + (allP ? 0 : 1);
      if (!allP) for (const t of f.types) rulesOn[t]!++;
    } else {
      edits += 1 + (allP && allT ? 0 : 1);
      if (!(allP && allT)) for (let t = 0; t < RECORD_TYPES; t++) rulesOn[t]!++;
    }
  }
  const layouts = how === "a layout per record type and profile" ? RECORD_TYPES * PROFILES : how === "one layout, visibility rules" ? 1 : RECORD_TYPES;
  return { layouts, edits, rulesPerRender: rulesOn.reduce((a, b) => a + b, 0) / RECORD_TYPES };
}

type MetaRule = { id: string; target: string; reads: string[] };

export function compileRules(rules: MetaRule[]): { ok: true; order: string[]; dependents: Record<string, string[]> } | { ok: false; cycle: string[] } {
  const producer = new Map(rules.map((r) => [r.target, r]));
  const readers = new Map<string, MetaRule[]>();
  for (const r of rules) for (const f of r.reads) readers.set(f, [...(readers.get(f) ?? []), r]);
  const state = new Map<string, "open" | "done">();
  const path: string[] = [];
  const visit = (f: string): string[] | undefined => {
    if (state.get(f) === "done") return undefined;
    if (state.get(f) === "open") return [...path.slice(path.indexOf(f)), f];
    state.set(f, "open");
    path.push(f);
    for (const r of readers.get(f) ?? []) {
      const cycle = visit(r.target);
      if (cycle) return cycle;
    }
    path.pop();
    state.set(f, "done");
    return undefined;
  };
  for (const f of new Set(rules.flatMap((r) => [...r.reads, r.target]))) {
    const cycle = visit(f);
    if (cycle) return { ok: false, cycle };
  }
  const placed = new Set<MetaRule>();
  const order: string[] = [];
  // ponytail: O(n²) scan, use Kahn's queue with a heap past a few thousand rules
  while (order.length < rules.length) {
    const next = rules.find((r) => !placed.has(r) && r.reads.every((f) => !producer.has(f) || placed.has(producer.get(f)!)))!;
    placed.add(next);
    order.push(next.id);
  }
  const rank = new Map(order.map((id, i) => [id, i]));
  const dependents: Record<string, string[]> = {};
  for (const f of readers.keys()) {
    const hit = new Set<string>();
    const walk = (x: string) => {
      for (const r of readers.get(x) ?? []) if (!hit.has(r.id)) {
        hit.add(r.id);
        walk(r.target);
      }
    };
    walk(f);
    dependents[f] = [...hit].sort((a, b) => rank.get(a)! - rank.get(b)!);
  }
  return { ok: true, order, dependents };
}

type LayoutField = { name: string; widget: string; fallbacks?: string[] };
type LayoutDef = { id: string; recordType?: string; profile?: string; fields: LayoutField[] };

export function resolveLayout(layouts: LayoutDef[], recordType: string, profile: string, caps: string[]): { id: string; fields: { name: string; widget: string; readOnly: boolean }[]; hidden: string[] } | null {
  let best: LayoutDef | undefined;
  let score = -1;
  for (const l of layouts) {
    if ((l.recordType ?? recordType) !== recordType || (l.profile ?? profile) !== profile) continue;
    const s = (l.recordType ? 2 : 0) + (l.profile ? 1 : 0);
    if (s > score) {
      best = l;
      score = s;
    }
  }
  if (!best) return null;
  const hidden: string[] = [];
  const fields = best.fields.flatMap((f) => {
    if (caps.includes(f.widget)) return [{ name: f.name, widget: f.widget, readOnly: false }];
    const fallback = f.fallbacks?.find((w) => caps.includes(w));
    if (fallback) return [{ name: f.name, widget: fallback, readOnly: true }];
    hidden.push(f.name);
    return [];
  });
  return { id: best.id, fields, hidden };
}
