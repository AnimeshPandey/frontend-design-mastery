import type { Rng } from "../../../lib/rng.js";

export type Task = { id: string; title: string; done: boolean; budget: number };
export type Op = { op: "add" | "remove" | "replace" | "test"; path: string; value?: unknown };

const keysOf = (path: string) => path.split("/").slice(1).map((k) => k.replace(/~1/g, "/").replace(/~0/g, "~"));
const same = (a: unknown, b: unknown): boolean =>
  a === b ||
  (typeof a === "object" && typeof b === "object" && a !== null && b !== null && Array.isArray(a) === Array.isArray(b) &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([k, v]) => k in b && same(v, (b as Record<string, unknown>)[k])));

function step(root: unknown, o: Op) {
  const ks = keysOf(o.path);
  const last = ks.pop()!;
  let at: any = root;
  for (const k of ks) {
    if (at === null || typeof at !== "object" || !(k in at)) throw new Error(`no path ${o.path}`);
    at = at[k];
  }
  if (Array.isArray(at)) {
    const i = last === "-" ? at.length : Number(last);
    if (!Number.isInteger(i) || i < 0 || i > at.length || (o.op !== "add" && i === at.length)) throw new Error(`no index ${o.path}`);
    if (o.op === "add") at.splice(i, 0, structuredClone(o.value));
    else if (o.op === "remove") at.splice(i, 1);
    else if (o.op === "replace") at[i] = structuredClone(o.value);
    else if (!same(at[i], o.value)) throw new Error(`test failed at ${o.path}`);
    return;
  }
  if (at === null || typeof at !== "object") throw new Error(`no path ${o.path}`);
  if (o.op !== "add" && !(last in at)) throw new Error(`no path ${o.path}`);
  if (o.op === "test") {
    if (!same(at[last], o.value)) throw new Error(`test failed at ${o.path}`);
  } else if (o.op === "remove") delete at[last];
  else at[last] = structuredClone(o.value);
}

// ponytail: add, remove, replace and test only; chapter 88's challenge has move and copy.
export function applyPatch<T>(doc: T, ops: Op[], atomic = true): { doc: T; error?: string } {
  const root = structuredClone(doc);
  try {
    for (const o of ops) step(root, o);
    return { doc: root };
  } catch (e) {
    return { doc: atomic ? doc : root, error: (e as Error).message };
  }
}

export type Intent = { kind: "done"; id: string } | { kind: "move"; from: string; to: string; amount: number } | { kind: "add"; task: Task };
export type Edit = { kind: "insert"; task: Task; index: number } | { kind: "delete"; id: string } | { kind: "budget"; id: string; budget: number };
export type Event = { t: number; who: "agent"; intent: Intent } | { t: number; who: "user"; edit: Edit };
export type Episode = { plan: Task[]; events: Event[] };

export function episode(rng: Rng, n: number, size = [6, 10], agentOps = [3, 6], userEdits = [0, 3]): Episode {
  const plan = Array.from({ length: rng.int(size[0]!, size[1]!) }, (_, i) => ({ id: `t${i + 1}`, title: `Task ${i + 1}`, done: false, budget: rng.int(10, 90) * 10 }));
  const pick = () => plan[rng.int(0, plan.length - 1)]!.id;
  const events: Event[] = [];
  for (let k = rng.int(agentOps[0]!, agentOps[1]!); k > 0; k--) {
    const r = rng.next();
    let to = pick();
    const from = pick();
    while (to === from) to = pick();
    const intent: Intent = r < 0.4 ? { kind: "done", id: from } : r < 0.85 ? { kind: "move", from, to, amount: rng.int(1, 10) * 10 } : { kind: "add", task: { id: `a${n}-${k}`, title: "Follow-up", done: false, budget: 0 } };
    events.push({ t: rng.next(), who: "agent", intent });
  }
  for (let k = rng.int(userEdits[0]!, userEdits[1]!); k > 0; k--) {
    const r = rng.next();
    const edit: Edit = r < 0.4 ? { kind: "insert", task: { id: `u${n}-${k}`, title: "My task", done: false, budget: 50 }, index: rng.int(0, 3) } : r < 0.6 ? { kind: "delete", id: pick() } : { kind: "budget", id: pick(), budget: rng.int(10, 90) * 10 };
    events.push({ t: rng.next(), who: "user", edit });
  }
  return { plan, events: events.sort((a, b) => a.t - b.t) };
}

export type Positional = { tasks: Task[] };
export type Keyed = { order: string[]; byId: Record<string, Task> };
export const keyed = (tasks: Task[]): Keyed => ({ order: tasks.map((t) => t.id), byId: Object.fromEntries(tasks.map((t) => [t.id, t])) });
export const tasksOf = (s: Keyed) => s.order.map((id) => s.byId[id]!);

export function positionalPatch(view: Task[], it: Intent, guarded: boolean): Op[] {
  const at = (id: string) => view.findIndex((t) => t.id === id);
  if (it.kind === "add") return [{ op: "add", path: "/tasks/-", value: it.task }];
  if (it.kind === "done") {
    const i = at(it.id);
    return [...(guarded ? [{ op: "test" as const, path: `/tasks/${i}/id`, value: it.id }] : []), { op: "replace", path: `/tasks/${i}/done`, value: true }];
  }
  const [i, j] = [at(it.from), at(it.to)];
  const [a, b] = [view[i]!.budget, view[j]!.budget];
  const guards: Op[] = guarded ? [{ op: "test", path: `/tasks/${i}/id`, value: it.from }, { op: "test", path: `/tasks/${i}/budget`, value: a }, { op: "test", path: `/tasks/${j}/id`, value: it.to }, { op: "test", path: `/tasks/${j}/budget`, value: b }] : [];
  return [...guards, { op: "replace", path: `/tasks/${i}/budget`, value: a - it.amount }, { op: "replace", path: `/tasks/${j}/budget`, value: b + it.amount }];
}

export function keyedPatch(view: Task[], it: Intent, guarded: boolean): Op[] {
  if (it.kind === "add") return [{ op: "add", path: `/byId/${it.task.id}`, value: it.task }, { op: "add", path: "/order/-", value: it.task.id }];
  if (it.kind === "done") return [{ op: "replace", path: `/byId/${it.id}/done`, value: true }];
  const a = view.find((t) => t.id === it.from)!.budget;
  const b = view.find((t) => t.id === it.to)!.budget;
  return [
    ...(guarded ? [{ op: "test" as const, path: `/byId/${it.from}/budget`, value: a }] : []),
    { op: "replace", path: `/byId/${it.from}/budget`, value: a - it.amount },
    ...(guarded ? [{ op: "test" as const, path: `/byId/${it.to}/budget`, value: b }] : []),
    { op: "replace", path: `/byId/${it.to}/budget`, value: b + it.amount },
  ];
}

function userOps(s: Positional | Keyed, e: Edit): Op[] {
  if ("tasks" in s) {
    const i = s.tasks.findIndex((t) => t.id === (e.kind === "insert" ? "" : e.id));
    if (e.kind === "insert") return [{ op: "add", path: `/tasks/${Math.min(e.index, s.tasks.length)}`, value: e.task }];
    if (i < 0) return [];
    return e.kind === "delete" ? [{ op: "remove", path: `/tasks/${i}` }] : [{ op: "replace", path: `/tasks/${i}/budget`, value: e.budget }];
  }
  if (e.kind === "insert") return [{ op: "add", path: `/byId/${e.task.id}`, value: e.task }, { op: "add", path: `/order/${Math.min(e.index, s.order.length)}`, value: e.task.id }];
  const i = s.order.indexOf(e.id);
  if (i < 0) return [];
  return e.kind === "delete" ? [{ op: "remove", path: `/byId/${e.id}` }, { op: "remove", path: `/order/${i}` }] : [{ op: "replace", path: `/byId/${e.id}/budget`, value: e.budget }];
}

export const STRATEGIES = ["positional paths", "positional paths with test ops", "agent snapshot at the end", "keyed by id with test ops"] as const;
export type Strategy = (typeof STRATEGIES)[number];
export type Tally = { agentOps: number; wrongTask: number; overwritten: number; rejected: number; lost: number };

export function play(ep: Episode, strategy: Strategy): Tally & { final: Task[] } {
  const tally: Tally = { agentOps: 0, wrongTask: 0, overwritten: 0, rejected: 0, lost: 0 };
  let view = structuredClone(ep.plan);
  let client: Positional | Keyed = strategy.startsWith("keyed") ? keyed(structuredClone(ep.plan)) : { tasks: structuredClone(ep.plan) };
  const edited = new Set<string>();
  for (const e of ep.events) {
    if (e.who === "user") {
      const ops = userOps(client, e.edit);
      if (strategy === "agent snapshot at the end" && ops.length) tally.lost++;
      client = applyPatch(client, ops).doc;
      if (e.edit.kind === "budget") edited.add(e.edit.id);
      continue;
    }
    tally.agentOps++;
    const ops = strategy.startsWith("keyed") ? keyedPatch(view, e.intent, true) : positionalPatch(view, e.intent, strategy === "positional paths with test ops");
    const assumed = new Map(view.map((t) => [t.id, t.budget]));
    view = applyPatch({ tasks: view }, positionalPatch(view, e.intent, false)).doc.tasks;
    if (strategy === "agent snapshot at the end") continue;
    const r = applyPatch(client, ops);
    if (r.error) {
      tally.rejected++;
      continue;
    }
    const intended = e.intent.kind === "done" ? [e.intent.id] : e.intent.kind === "move" ? [e.intent.from, e.intent.to] : [];
    const writes = ops.filter((o) => o.op === "replace");
    writes.forEach((o, k) => {
      const ks = keysOf(o.path);
      const hit = ks[0] === "tasks" ? (client as Positional).tasks[Number(ks[1])]!.id : ks[1]!;
      if (hit !== intended[k]) tally.wrongTask++;
      const now = ks[0] === "tasks" ? (client as Positional).tasks[Number(ks[1])]!.budget : (client as Keyed).byId[hit]!.budget;
      if (ks[2] === "budget" && edited.has(hit) && now !== assumed.get(intended[k]!)) tally.overwritten++;
    });
    client = r.doc;
  }
  if (strategy === "agent snapshot at the end") client = { tasks: view };
  return { ...tally, final: "tasks" in client ? client.tasks : tasksOf(client) };
}

export const total = (tasks: Task[]) => tasks.reduce((n, t) => n + t.budget, 0);

export function halfApplied(ep: Episode, atomic: boolean) {
  let client = keyed(structuredClone(ep.plan));
  let view = structuredClone(ep.plan);
  let failed = 0;
  let drift = 0;
  for (const e of ep.events) {
    if (e.who === "user") {
      client = applyPatch(client, userOps(client, e.edit)).doc;
      continue;
    }
    const ops = keyedPatch(view, e.intent, false);
    view = applyPatch({ tasks: view }, positionalPatch(view, e.intent, false)).doc.tasks;
    const before = total(tasksOf(client));
    const r = applyPatch(client, ops, atomic);
    if (r.error && e.intent.kind === "move") {
      failed++;
      drift += Math.abs(total(tasksOf(r.doc)) - before);
    }
    client = r.doc;
  }
  return { failed, drift };
}

export function cadence(ep: Episode, every: number) {
  let view = structuredClone(ep.plan);
  let bytes = JSON.stringify({ tasks: view }).length;
  let deltas = 0;
  for (const e of ep.events) {
    if (e.who !== "agent") continue;
    const ops = positionalPatch(view, e.intent, false);
    view = applyPatch({ tasks: view }, ops).doc.tasks;
    deltas++;
    if (every === 1) bytes += JSON.stringify({ tasks: view }).length;
    else bytes += JSON.stringify(ops).length + (every > 0 && deltas % every === 0 ? JSON.stringify({ tasks: view }).length : 0);
  }
  return { bytes, worstWait: every === 1 ? 0 : every > 0 ? every - 1 : deltas - 1 };
}

type Pos = { array: string; index: number | "-"; rest: string } | null;
// ponytail: rebases /tasks only; other arrays need the document to recognise them.
const pos = (path: string): Pos => {
  const m = /^(\/tasks)\/(\d+|-)(\/.*)?$/.exec(path);
  return m ? { array: m[1]!, index: m[2] === "-" ? "-" : Number(m[2]), rest: m[3] ?? "" } : null;
};
const at = (p: NonNullable<Pos>, index: number | "-") => `${p.array}/${index}${p.rest}`;

// Moves op `a` past op `b`, both in the same coordinates; `after` puts a's insert after b's at a tie.
function transform(a: Op, b: Op, after: boolean): Op | null {
  const pa = pos(a.path);
  const pb = pos(b.path);
  if (!pa || !pb || pb.rest !== "" || pb.index === "-" || pa.index === "-") return a;
  const i = pa.index;
  const j = pb.index;
  if (b.op === "add") return i > j || (i === j && (a.op !== "add" || pa.rest !== "" || after)) ? { ...a, path: at(pa, i + 1) } : a;
  if (b.op === "remove") {
    if (i > j) return { ...a, path: at(pa, i - 1) };
    if (i === j) return a.op === "add" && pa.rest === "" ? a : null;
  }
  return a;
}

export function rebase(local: Op[], remote: Op[]): Op[] {
  let rs = [...remote];
  const out: Op[] = [];
  for (const l of local) {
    let cur: Op | null = l;
    for (const r of rs) if (cur) cur = transform(cur, r, true);
    rs = rs.map((r) => transform(r, l, false)).filter((r): r is Op => r !== null);
    if (cur) out.push(cur);
  }
  return out;
}

const esc = (k: string) => k.replace(/~/g, "~0").replace(/\//g, "~1");
const kind = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

export function diff(a: unknown, b: unknown, path = ""): Op[] {
  if (JSON.stringify(a) === JSON.stringify(b) && kind(a) !== "object") return [];
  if (kind(a) !== kind(b) || (kind(a) !== "object" && kind(a) !== "array")) return JSON.stringify(a) === JSON.stringify(b) ? [] : [{ op: "replace", path, value: b }];
  const out: Op[] = [];
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) out.push(...diff(a[i], b[i], `${path}/${i}`));
    for (let i = a.length - 1; i >= b.length; i--) out.push({ op: "remove", path: `${path}/${i}` });
    for (let i = a.length; i < b.length; i++) out.push({ op: "add", path: `${path}/-`, value: b[i] });
    return out;
  }
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  for (const k of Object.keys(x)) {
    if (k in y) out.push(...diff(x[k], y[k], `${path}/${esc(k)}`));
    else out.push({ op: "remove", path: `${path}/${esc(k)}` });
  }
  for (const k of Object.keys(y)) if (!(k in x)) out.push({ op: "add", path: `${path}/${esc(k)}`, value: y[k] });
  return out;
}
