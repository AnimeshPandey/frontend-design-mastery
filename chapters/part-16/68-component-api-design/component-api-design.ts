import type { Rng } from "../../../lib/rng.js";

export function booleanStates(flags: string[], exclusive: string[][]): { possible: number; valid: number } {
  let valid = 0;
  for (let mask = 0; mask < 1 << flags.length; mask++) {
    const on = new Set(flags.filter((_, i) => mask & (1 << i)));
    if (exclusive.every((group) => group.filter((f) => on.has(f)).length <= 1)) valid++;
  }
  return { possible: 1 << flags.length, valid };
}

export function unionStates(flags: string[], exclusive: string[][]): number {
  const grouped = new Set(exclusive.flat());
  const free = flags.filter((f) => !grouped.has(f)).length;
  return exclusive.reduce((n, g) => n * (g.length + 1), 2 ** free);
}

export type PropSpec = { type: string[]; required: boolean };
export type Api = Record<string, PropSpec>;
export type Bump = "major" | "minor" | "patch";

export function classify(before: Api, after: Api): { bump: Bump; reasons: string[] } {
  const major: string[] = [];
  const minor: string[] = [];
  for (const [name, b] of Object.entries(before)) {
    const a = after[name];
    if (!a) {
      major.push(`removed ${name}`);
      continue;
    }
    if (a.required && !b.required) major.push(`${name} became required`);
    if (!a.required && b.required) minor.push(`${name} became optional`);
    const lost = b.type.filter((t) => !a.type.includes(t));
    const gained = a.type.filter((t) => !b.type.includes(t));
    if (lost.length) major.push(`${name} no longer accepts ${lost.join(", ")}`);
    if (gained.length) minor.push(`${name} also accepts ${gained.join(", ")}`);
  }
  for (const [name, a] of Object.entries(after)) {
    if (before[name]) continue;
    (a.required ? major : minor).push(`added ${a.required ? "required" : "optional"} ${name}`);
  }
  const bump: Bump = major.length ? "major" : minor.length ? "minor" : "patch";
  return { bump, reasons: [...major, ...minor] };
}

export const CHANGES = [
  "add optional prop",
  "add required prop",
  "remove prop",
  "rename prop",
  "widen a union",
  "narrow a union",
  "make optional prop required",
  "make required prop optional",
  "docs or styling only",
] as const;
export type ChangeKind = (typeof CHANGES)[number];

export function makeApi(rng: Rng, n: number): Api {
  const api: Api = {};
  for (let i = 0; i < n; i++) api[`prop${i}`] = { type: Array.from({ length: rng.int(1, 4) }, (_, j) => `v${j}`), required: rng.next() < 0.3 };
  return api;
}

export function applyChange(rng: Rng, api: Api, kind: ChangeKind): Api {
  const out: Api = Object.fromEntries(Object.entries(api).map(([k, v]) => [k, { type: [...v.type], required: v.required }]));
  const names = Object.keys(out);
  const pick = (ok: (p: PropSpec) => boolean) => {
    const pool = names.filter((n) => ok(out[n]!));
    return pool.length ? pool[rng.int(0, pool.length - 1)]! : undefined;
  };
  const fresh = `prop${names.length}`;
  const name = pick(() => true)!;
  switch (kind) {
    case "add optional prop": out[fresh] = { type: ["v0"], required: false }; break;
    case "add required prop": out[fresh] = { type: ["v0"], required: true }; break;
    case "remove prop": delete out[name]; break;
    case "rename prop": out[`${name}New`] = out[name]!; delete out[name]; break;
    case "widen a union": out[name]!.type.push(`v${out[name]!.type.length}`); break;
    case "narrow a union": { const n = pick((p) => p.type.length > 1); if (n) out[n]!.type.pop(); break; }
    case "make optional prop required": { const n = pick((p) => !p.required); if (n) out[n]!.required = true; break; }
    case "make required prop optional": { const n = pick((p) => p.required); if (n) out[n]!.required = false; break; }
    case "docs or styling only": break;
  }
  return out;
}

export type TypedProp = PropSpec & { kind: "value" | "callback" };

export function classifyWithCallbacks(before: Record<string, TypedProp>, after: Record<string, TypedProp>) {
  const plain = (api: Record<string, TypedProp>) => Object.fromEntries(Object.entries(api).filter(([, p]) => p.kind === "value"));
  const { reasons } = classify(plain(before), plain(after));
  const major = reasons.filter((r) => /^removed|became required|no longer accepts|added required/.test(r));
  const minor = reasons.filter((r) => !major.includes(r));
  for (const [name, b] of Object.entries(before)) {
    const a = after[name];
    if (b.kind !== "callback") continue;
    if (!a) {
      major.push(`removed ${name}`);
      continue;
    }
    const gained = a.type.filter((t) => !b.type.includes(t));
    const lost = b.type.filter((t) => !a.type.includes(t));
    if (gained.length) major.push(`${name} may now receive ${gained.join(", ")}`);
    if (lost.length) minor.push(`${name} no longer receives ${lost.join(", ")}`);
  }
  const bump: Bump = major.length ? "major" : minor.length ? "minor" : "patch";
  return { bump, reasons: [...major, ...minor] };
}

export function createDeprecations(list: Array<{ prop: string; since: string; use: string }>, version: string) {
  const parse = (v: string) => v.split(".").map(Number) as [number, number, number];
  const atLeast = (a: string, b: string) => {
    const [x, y] = [parse(a), parse(b)];
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!;
    return true;
  };
  const warned = new Set<string>();
  return {
    check(used: string[]) {
      const warnings: string[] = [];
      const errors: string[] = [];
      for (const d of list) {
        if (!used.includes(d.prop) || !atLeast(version, d.since)) continue;
        const removedIn = `${parse(d.since)[0] + 1}.0.0`;
        if (atLeast(version, removedIn)) errors.push(`${d.prop} was removed in ${removedIn}; use ${d.use}`);
        else if (!warned.has(d.prop)) {
          warned.add(d.prop);
          warnings.push(`${d.prop} is deprecated since ${d.since}; use ${d.use}`);
        }
      }
      return { warnings, errors };
    },
  };
}
