import type { Rng } from "../../../lib/rng.js";

const exp = (rng: Rng, mean: number) => -Math.log(1 - rng.next()) * mean;
export const DAYS = 365;

export function onlineDays(rng: Rng, days: number, spellChance: number, spellMean: number) {
  const on: boolean[] = [];
  while (on.length < days) {
    if (rng.next() < spellChance) {
      const n = Math.max(1, Math.round(exp(rng, spellMean)));
      for (let i = 0; i < n && on.length < days; i++) on.push(false);
    } else on.push(true);
  }
  return on;
}

export type Member = { project: number; from: number; to: number };
export type User = { online: boolean[]; resets: number[]; members: Member[] };
export type Workspace = { rows: number[]; users: User[] };

// Each user starts in 3 projects and moves to a new one about twice a year.
export function workspace(rng: Rng, users: number, projects: number, total: number): Workspace {
  const pick = (n: number) => Math.floor(rng.next() * n);
  const rows = Array.from({ length: projects }, () => Math.round((total / projects) * (0.5 + rng.next())));
  const make = (): User => {
    const members: Member[] = [];
    const open = new Map<number, Member>();
    const ever = new Set<number>();
    const join = (project: number, from: number) => {
      const m = { project, from, to: DAYS };
      members.push(m);
      open.set(project, m);
      ever.add(project);
    };
    while (open.size < 3) {
      const p = pick(projects);
      if (!ever.has(p)) join(p, 0);
    }
    for (let day = exp(rng, 180); day < DAYS; day += exp(rng, 180)) {
      const d = Math.floor(day);
      const leaving = [...open.keys()][pick(open.size)]!;
      open.get(leaving)!.to = d;
      open.delete(leaving);
      let next = pick(projects);
      while (ever.has(next)) next = pick(projects);
      join(next, d);
    }
    const resets: number[] = [];
    for (let day = exp(rng, 180); day < DAYS; day += exp(rng, 180)) resets.push(Math.floor(day));
    return { online: onlineDays(rng, DAYS, 0.01, 5), resets, members };
  };
  return { rows, users: Array.from({ length: users }, make) };
}

export const SYNC = [
  { how: "sync the whole workspace, hide rows in the UI", id: "all" },
  { how: "filter on the server when a client subscribes, keep what was synced", id: "subscribe" },
  { how: "filter on the server and send removals, but the search index keeps entries", id: "index" },
  { how: "send removals that also purge the search index and file cache", id: "purge" },
] as const;
export type Sync = (typeof SYNC)[number];

const firstFrom = (from: number, ok: (d: number) => boolean) => {
  for (let d = from; d < DAYS; d++) if (ok(d)) return d;
  return DAYS;
};

// The search index rebuilds on the first day of each week, skipped if offline.
export function removedAt(u: User, leave: number, s: Sync) {
  if (s.id === "all") return DAYS;
  if (s.id === "subscribe") return u.resets.find((r) => r >= leave) ?? DAYS;
  if (s.id === "index") return firstFrom(leave, (d) => u.online[d]! && d % 7 === 0);
  return firstFrom(leave, (d) => u.online[d]!);
}

export function exposure(ws: Workspace, s: Sync) {
  let unauthorized = 0;
  let authorized = 0;
  let longest = 0;
  const total = ws.rows.reduce((a, b) => a + b, 0);
  for (const u of ws.users) {
    let memberDays = 0;
    for (const m of u.members) {
      const rows = ws.rows[m.project]!;
      authorized += rows * (m.to - m.from);
      memberDays += rows * (m.to - m.from);
      if (m.to < DAYS) {
        const gone = removedAt(u, m.to, s);
        if (s.id !== "all") unauthorized += rows * (gone - m.to);
        longest = Math.max(longest, gone - m.to);
      }
    }
    if (s.id === "all") unauthorized += total * DAYS - memberDays;
  }
  const deviceDays = ws.users.length * DAYS;
  const perDevice = unauthorized / deviceDays;
  return { notAllowed: Math.round(perDevice * 10) / 10, synced: Math.round((authorized + unauthorized) / deviceDays), longest };
}

export type Exit = { lost: boolean; day: number; logsOut: boolean; hostile: boolean; reconnect: number; wiped: number };

// Leavers and lost devices; a hostile holder never lets the app reach the server again.
export function exits(rng: Rng, leavers: number, lost: number): Exit[] {
  const leaver = (): Exit => ({
    lost: false,
    day: Math.floor(rng.next() * DAYS),
    logsOut: rng.next() < 0.4,
    hostile: rng.next() < 0.1,
    reconnect: exp(rng, 0.5),
    wiped: rng.next() < 0.7 ? exp(rng, 14) : Infinity,
  });
  const device = (): Exit => ({ lost: true, day: Math.floor(rng.next() * DAYS), logsOut: false, hostile: rng.next() < 0.7, reconnect: exp(rng, 1), wiped: Infinity });
  return [...Array.from({ length: leavers }, leaver), ...Array.from({ length: lost }, device)];
}

export const REVOKE = [
  { how: "nothing: data stays until the device is wiped", logout: false, refused: false, lease: Infinity },
  { how: "delete local data on logout", logout: true, refused: false, lease: Infinity },
  { how: "plus delete it when the server refuses the next sync", logout: true, refused: true, lease: Infinity },
  { how: "plus a 7-day lease on the key to the encrypted local store", logout: true, refused: true, lease: 7 },
  { how: "plus a 1-day lease", logout: true, refused: true, lease: 1 },
] as const;
export type Revoke = (typeof REVOKE)[number];

export function readableDays(e: Exit, r: Revoke) {
  let days = Math.min(e.wiped, DAYS - e.day);
  if (r.logout && e.logsOut) return 0;
  if (r.refused && !e.hostile) days = Math.min(days, e.reconnect);
  return Math.min(days, r.lease);
}

export function lockedOut(staff: boolean[][], lease: number) {
  if (lease === Infinity) return 0;
  let days = 0;
  for (const on of staff) {
    let run = 0;
    for (const d of [...on, true]) {
      if (!d) run++;
      else {
        days += Math.max(0, run - lease);
        run = 0;
      }
    }
  }
  return days;
}

export function revoke(es: Exit[], staff: boolean[][], r: Revoke) {
  const days = es.map((e) => readableDays(e, r));
  return {
    readable: Math.round(days.reduce((a, b) => a + b, 0)),
    afterWeek: days.filter((d) => d > 7).length,
    locked: lockedOut(staff, r.lease),
  };
}

export const WRITES = [
  { how: "apply every write the client sends", id: "trust" },
  { how: "check permission at the time the client says it wrote", id: "claimed" },
  { how: "check permission now, roll rejected writes back on the device", id: "rollback" },
  { how: "check permission now, keep rejected writes as drafts for the user", id: "drafts" },
] as const;
export type Writes = (typeof WRITES)[number];

export const EDITS_PER_DAY = 7;

// Edits queued offline sync on the next online day; access ends at the start of the leave day.
export function staleEdits(ws: Workspace) {
  let before = 0;
  let after = 0;
  for (const u of ws.users) {
    for (const m of u.members) {
      if (m.to >= DAYS) continue;
      const sync = firstFrom(m.to, (d) => u.online[d]!);
      if (sync >= DAYS) continue;
      let d = m.to - 1;
      while (d >= m.from && !u.online[d]) d--;
      before += EDITS_PER_DAY * (m.to - 1 - d);
      after += EDITS_PER_DAY * (sync - m.to);
    }
  }
  return { before, after };
}

export function writes(stale: { before: number; after: number }, forged: number, w: Writes) {
  const all = stale.before + stale.after;
  if (w.id === "trust") return { applied: all + forged, forged, lost: 0, drafts: 0 };
  if (w.id === "claimed") return { applied: stale.before + forged, forged, lost: stale.after, drafts: 0 };
  if (w.id === "rollback") return { applied: 0, forged: 0, lost: all, drafts: 0 };
  return { applied: 0, forged: 0, lost: 0, drafts: all };
}

type Rule = { field: string; eq: unknown } | { field: string; in: unknown } | { all: Rule[] } | { any: Rule[] };

export function compileRule(rule: Rule, ctx: Record<string, unknown>): (row: Record<string, unknown>) => boolean {
  const value = (v: unknown) => {
    if (typeof v !== "string" || !v.startsWith("$")) return v;
    const key = v.slice(1);
    if (!(key in ctx)) throw new Error(`unknown variable ${v}`);
    return ctx[key];
  };
  if ("all" in rule) {
    const parts = rule.all.map((r) => compileRule(r, ctx));
    return (row) => parts.every((p) => p(row));
  }
  if ("any" in rule) {
    const parts = rule.any.map((r) => compileRule(r, ctx));
    return (row) => parts.some((p) => p(row));
  }
  if ("in" in rule) {
    const list = value(rule.in);
    if (!Array.isArray(list)) throw new Error(`"in" needs an array for ${rule.field}`);
    return (row) => list.includes(row[rule.field]);
  }
  const want = value(rule.eq);
  return (row) => row[rule.field] === want;
}

export function replay(batch: { id: string; row: string; project: string }[], canWrite: (project: string) => boolean, seen: Set<string>) {
  const applied: string[] = [];
  const rejected: string[] = [];
  const duplicates: string[] = [];
  const blocked = new Set<string>();
  for (const m of batch) {
    if (seen.has(m.id)) duplicates.push(m.id);
    else if (blocked.has(m.row) || !canWrite(m.project)) {
      blocked.add(m.row);
      rejected.push(m.id);
    } else {
      seen.add(m.id);
      applied.push(m.id);
    }
  }
  return { applied, rejected, duplicates };
}
