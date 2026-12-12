import type { Rng } from "../../../lib/rng.js";

export type Tuple = { object: string; relation: string; subject: string };

export const ACTIONS = { view: "viewer", edit: "editor", share: "owner", delete: "owner" } as const;
export type Action = keyof typeof ACTIONS;
const IMPLIED: Record<string, string> = { viewer: "editor", editor: "owner" };

export class Store {
  reads = 0;
  private index = new Map<string, string[]>();
  constructor(tuples: Tuple[]) {
    for (const t of tuples) {
      const key = `${t.object}#${t.relation}`;
      this.index.set(key, [...(this.index.get(key) ?? []), t.subject]);
    }
  }
  subjects(object: string, relation: string): string[] {
    this.reads++;
    return this.index.get(`${object}#${relation}`) ?? [];
  }
}

export function check(store: Store, object: string, relation: string, user: string, memo = new Map<string, boolean>()): boolean {
  const stack = new Set<string>();
  const go = (obj: string, rel: string): { ok: boolean; cut: boolean } => {
    const key = `${obj}#${rel}@${user}`;
    const known = memo.get(key);
    if (known !== undefined) return { ok: known, cut: false };
    if (stack.has(key)) return { ok: false, cut: true };
    stack.add(key);
    let ok = false;
    let cut = false;
    const attempt = (o: string, r: string) => {
      if (ok) return;
      const res = go(o, r);
      ok = res.ok;
      cut ||= res.cut;
    };
    for (const s of store.subjects(obj, rel)) {
      if (s === user) ok = true;
      const [o, r] = s.split("#");
      if (r) attempt(o!, r);
      if (ok) break;
    }
    if (IMPLIED[rel]) attempt(obj, IMPLIED[rel]);
    if (rel !== "member") for (const p of ok ? [] : store.subjects(obj, "parent")) attempt(p, rel);
    stack.delete(key);
    // ponytail: a false reached through a cycle cut is not cached, it may be wrong
    if (ok || !cut) memo.set(key, ok);
    return { ok, cut: !ok && cut };
  };
  return go(object, relation).ok;
}

export type Role = "admin" | "member" | "guest";
export type Doc = { id: string; folder: string; creator: string };
export type Workspace = { tuples: Tuple[]; docs: Doc[]; users: string[]; roles: Map<string, Role>; depth: Map<string, number> };

export function workspace(rng: Rng, folders = 300, docs = 2000, users = 120): Workspace {
  const tuples: Tuple[] = [];
  const pick = <T>(xs: T[]) => xs[rng.int(0, xs.length - 1)]!;
  const people = Array.from({ length: users }, (_, i) => `user:u${i}`);
  const roles = new Map(people.map((u, i): [string, Role] => [u, i < 6 ? "admin" : i >= users - 20 ? "guest" : "member"]));
  const staff = people.filter((u) => roles.get(u) !== "guest");
  const groups = Array.from({ length: 12 }, (_, i) => `group:g${i}`);
  for (const u of staff) tuples.push({ object: "group:all", relation: "member", subject: u });
  for (const g of groups) for (let k = 0; k < rng.int(5, 15); k++) tuples.push({ object: g, relation: "member", subject: pick(staff) });
  for (let i = 1; i < groups.length; i += 3) tuples.push({ object: groups[i]!, relation: "member", subject: `${groups[i - 1]}#member` });
  for (const u of people.slice(0, 6)) tuples.push({ object: "folder:f0", relation: "owner", subject: u });
  const depth = new Map([["folder:f0", 0]]);
  const all = ["folder:f0"];
  for (let i = 1; i < folders; i++) {
    const deep = all.filter((f) => depth.get(f)! < 8);
    const parent = i < 20 ? "folder:f0" : pick(rng.next() < 0.6 ? deep.slice(-40) : deep);
    const f = `folder:f${i}`;
    all.push(f);
    depth.set(f, depth.get(parent)! + 1);
    tuples.push({ object: f, relation: "parent", subject: parent });
    if (parent === "folder:f0") {
      if (rng.next() < 0.6) tuples.push({ object: f, relation: "viewer", subject: "group:all#member" });
      tuples.push({ object: f, relation: rng.next() < 0.5 ? "editor" : "viewer", subject: `${pick(groups)}#member` });
    } else if (rng.next() < 0.25) {
      tuples.push({ object: f, relation: pick(["viewer", "editor", "owner"]), subject: rng.next() < 0.5 ? pick(people) : `${pick(groups)}#member` });
    }
  }
  const list: Doc[] = [];
  const busy = all.filter((f) => depth.get(f)! >= 3).slice(0, 4);
  for (let i = 0; i < docs; i++) {
    const folder = i < 200 ? busy[i % busy.length]! : pick(all);
    const doc = { id: `doc:d${i}`, folder, creator: pick(staff) };
    list.push(doc);
    depth.set(doc.id, depth.get(folder)! + 1);
    tuples.push({ object: doc.id, relation: "parent", subject: folder }, { object: doc.id, relation: "owner", subject: doc.creator });
    const shares = rng.next() < 0.3 ? rng.int(1, 3) : 0;
    for (let k = 0; k < shares; k++) tuples.push({ object: doc.id, relation: pick(["viewer", "viewer", "editor"]), subject: rng.next() < 0.7 ? pick(people) : `${pick(groups)}#member` });
  }
  return { tuples, docs: list, users: people, roles, depth };
}

export function bundled(role: Role, action: Action, doc: Doc, user: string): boolean {
  if (role === "admin") return true;
  if (role === "guest") return action === "view";
  return action === "view" || action === "edit" || doc.creator === user;
}

export const RTT = 80;
export const PARALLEL = 6;
export const READ_MS = 0.02;

export const STRATEGIES = ["roles shipped in the bundle", "one check per button", "one batched check", "permissions returned with the list"] as const;
export type Strategy = (typeof STRATEGIES)[number];
export type ScreenCost = { requests: number; ms: number; reads: number; shownDenied: number; hiddenAllowed: number };

export function screen(ws: Workspace, docs: Doc[], user: string, strategy: Strategy): ScreenCost {
  const store = new Store(ws.tuples);
  const shared = new Map<string, boolean>();
  let shownDenied = 0;
  let hiddenAllowed = 0;
  for (const doc of docs)
    for (const action of Object.keys(ACTIONS) as Action[]) {
      const memo = strategy === "one check per button" ? new Map<string, boolean>() : shared;
      const truth = check(store, doc.id, ACTIONS[action], user, memo);
      const shown = strategy === "roles shipped in the bundle" ? bundled(ws.roles.get(user)!, action, doc, user) : truth;
      if (shown && !truth) shownDenied++;
      if (!shown && truth) hiddenAllowed++;
    }
  const checks = docs.length * Object.keys(ACTIONS).length;
  if (strategy === "roles shipped in the bundle") return { requests: 0, ms: 0, reads: 0, shownDenied, hiddenAllowed };
  const server = store.reads * READ_MS;
  if (strategy === "one check per button") return { requests: checks, ms: Math.ceil(checks / PARALLEL) * RTT + server, reads: store.reads, shownDenied, hiddenAllowed };
  if (strategy === "one batched check") return { requests: 1, ms: RTT + server, reads: store.reads, shownDenied, hiddenAllowed };
  return { requests: 0, ms: server, reads: store.reads, shownDenied, hiddenAllowed };
}

export const PUSH_MS = 300;
export const REPLICA_MS = 5;
export const LEADER_MS = 45;
export const AUTOSAVE_MS = 5_000;

export const POLICIES = [
  { name: "cache decisions 5 min, server reads a replica", ttl: 300_000, push: false, read: "replica" },
  { name: "cache decisions 30 s, server reads a replica", ttl: 30_000, push: false, read: "replica" },
  { name: "push revocations, server reads a replica", ttl: 300_000, push: true, read: "replica" },
  { name: "push revocations, server checks at the content's token", ttl: 300_000, push: true, read: "token" },
  { name: "push revocations, server always reads the leader", ttl: 300_000, push: true, read: "leader" },
] as const;
export type Policy = (typeof POLICIES)[number];

export type Revocation = { cacheAge: number; editing: boolean; saveAt: number; lags: number[]; write: number };

export function lag(rng: Rng): number {
  return rng.next() < 0.9 ? rng.int(0, 1_000) : rng.int(1_000, 15_000);
}

export function revocations(rng: Rng, n: number): Revocation[] {
  return Array.from({ length: n }, () => ({
    cacheAge: rng.next(),
    editing: rng.next() < 0.5,
    saveAt: rng.int(1, AUTOSAVE_MS),
    lags: Array.from({ length: 12 }, () => lag(rng)),
    write: rng.int(500, 10_000),
  }));
}

export type Outcome = { staleMs: number; lostMs: number; leaked: boolean; checkMs: number };

export function revoke(r: Revocation, p: Policy): Outcome {
  let lagIdx = 0;
  const nextLag = () => r.lags[lagIdx++ % (r.lags.length - 1)]!;
  let readOnlyAt = Infinity;
  if (p.push) readOnlyAt = PUSH_MS;
  else {
    for (let t = p.ttl * (1 - r.cacheAge); t < 600_000 && readOnlyAt === Infinity; t += p.ttl) if (nextLag() <= t) readOnlyAt = t;
  }
  if (r.editing) readOnlyAt = Math.min(readOnlyAt, r.saveAt + RTT);
  const staleMs = Math.min(readOnlyAt, 600_000);
  const fetchAt = r.write + 100;
  const l = r.lags[r.lags.length - 1]!;
  const replicaFresh = l <= fetchAt;
  const leaked = p.read === "replica" && !replicaFresh;
  return { staleMs, lostMs: r.editing ? staleMs : 0, leaked, checkMs: checkLatency(p, fetchAt - r.write, l) };
}

export function checkLatency(p: Policy, contentAgeMs: number, lagMs: number): number {
  if (p.read === "leader") return LEADER_MS;
  if (p.read === "token" && lagMs > contentAgeMs) return LEADER_MS;
  return REPLICA_MS;
}

export function readMix(rng: Rng, n: number): { age: number; lag: number }[] {
  return Array.from({ length: n }, () => ({ age: rng.next() < 0.02 ? rng.int(0, 5_000) : rng.int(60_000, 86_400_000), lag: lag(rng) }));
}

export function chain(depth: number, docs: number): { tuples: Tuple[]; docs: string[] } {
  const tuples: Tuple[] = [{ object: "group:outer", relation: "member", subject: "group:inner#member" }, { object: "group:inner", relation: "member", subject: "user:ana" }];
  tuples.push({ object: "folder:c0", relation: "viewer", subject: "group:outer#member" });
  for (let d = 1; d < depth; d++) tuples.push({ object: `folder:c${d}`, relation: "parent", subject: `folder:c${d - 1}` });
  const ids = Array.from({ length: docs }, (_, i) => `doc:x${i}`);
  for (const id of ids) tuples.push({ object: id, relation: "parent", subject: `folder:c${depth - 1}` }, { object: id, relation: "owner", subject: "user:bo" });
  return { tuples, docs: ids };
}

const RELATION: Record<string, string> = { view: "viewer", edit: "editor", share: "owner", delete: "owner" };

export function checkBatch(tuples: string[], checks: string[]): { allowed: boolean[]; reads: number } {
  const index = new Map<string, string[]>();
  for (const line of tuples) {
    const at = line.indexOf("@");
    const key = line.slice(0, at);
    index.set(key, [...(index.get(key) ?? []), line.slice(at + 1)]);
  }
  const looked = new Map<string, string[]>();
  let reads = 0;
  const lookup = (key: string) => {
    let found = looked.get(key);
    if (!found) {
      reads++;
      found = index.get(key) ?? [];
      looked.set(key, found);
    }
    return found;
  };
  const memo = new Map<string, boolean>();
  const allowed = checks.map((c) => {
    const at = c.lastIndexOf("@");
    const user = c.slice(at + 1);
    const [object, action] = c.slice(0, at).split("#");
    const stack = new Set<string>();
    const go = (obj: string, rel: string): { ok: boolean; cut: boolean } => {
      const key = `${obj}#${rel}@${user}`;
      const known = memo.get(key);
      if (known !== undefined) return { ok: known, cut: false };
      if (stack.has(key)) return { ok: false, cut: true };
      stack.add(key);
      let ok = false;
      let cut = false;
      const attempt = (o: string, r: string) => {
        if (ok) return;
        const res = go(o, r);
        ok = res.ok;
        cut ||= res.cut;
      };
      for (const s of lookup(`${obj}#${rel}`)) {
        if (s === user) ok = true;
        const [o, r] = s.split("#");
        if (r) attempt(o!, r);
        if (ok) break;
      }
      if (IMPLIED[rel]) attempt(obj, IMPLIED[rel]);
      if (rel !== "member" && !ok) for (const p of lookup(`${obj}#parent`)) attempt(p, rel);
      stack.delete(key);
      if (ok || !cut) memo.set(key, ok);
      return { ok, cut: !ok && cut };
    };
    return go(object!, RELATION[action!]!).ok;
  });
  return { allowed, reads };
}

type CacheEvent = { t: number; type: "grant" | "revoke" | "show"; user: string; object: string; action: string };

export function staleDecisions(events: CacheEvent[], opts: { ttlMs: number; pushRevokes: boolean }): { shownDenied: number[]; hiddenAllowed: number[] } {
  const truth = new Set<string>();
  const cache = new Map<string, { at: number; allowed: boolean }>();
  const shownDenied: number[] = [];
  const hiddenAllowed: number[] = [];
  for (const e of events) {
    const key = `${e.user}|${e.object}|${e.action}`;
    if (e.type === "grant") truth.add(key);
    else if (e.type === "revoke") {
      truth.delete(key);
      if (opts.pushRevokes) for (const k of [...cache.keys()]) if (k.startsWith(`${e.user}|${e.object}|`)) cache.delete(k);
    } else {
      const actual = truth.has(key);
      let entry = cache.get(key);
      if (!entry || e.t - entry.at >= opts.ttlMs) {
        entry = { at: e.t, allowed: actual };
        cache.set(key, entry);
      }
      if (entry.allowed && !actual) shownDenied.push(e.t);
      if (!entry.allowed && actual) hiddenAllowed.push(e.t);
    }
  }
  return { shownDenied, hiddenAllowed };
}
