import type { Rng } from "../../../lib/rng.js";

export type Memory = { kind: "preference" | "fact"; project: number; classedAsPreference: boolean };
export type User = { projects: number; rivals: [number, number] | null; memories: Memory[]; sessions: number[] };

// 40 memories and 40 sessions per user over a quarter; a quarter of users work for two rival clients.
export function users(rng: Rng, n: number): User[] {
  return Array.from({ length: n }, () => {
    const projects = rng.int(3, 6);
    const memories = Array.from({ length: 40 }, (): Memory => {
      const kind = rng.next() < 0.3 ? "preference" : "fact";
      return { kind, project: rng.int(0, projects - 1), classedAsPreference: kind === "preference" ? rng.next() < 0.95 : rng.next() < 0.05 };
    });
    return { projects, rivals: rng.next() < 0.25 ? [0, 1] : null, memories, sessions: Array.from({ length: 40 }, () => rng.int(0, projects - 1)) };
  });
}

export const SCOPE = [
  { how: "one memory per user, recalled in every project", scope: "user" },
  { how: "a separate memory per project", scope: "project" },
  { how: "per project, plus a user profile for preferences only", scope: "split" },
] as const;
export type Scope = (typeof SCOPE)[number];

export const CONFUSE = 0.01;

// A memory from another project surfaces when its wording matches the question: 1% per memory per session.
export function scope(rng: Rng, us: User[], s: Scope) {
  let sessions = 0;
  let leaked = 0;
  let rival = 0;
  let missingPreference = 0;
  for (const u of us) {
    for (const p of u.sessions) {
      sessions++;
      const visible = (m: Memory) =>
        s.scope === "user" || m.project === p || (s.scope === "split" && m.classedAsPreference);
      for (const m of u.memories) {
        if (m.kind !== "fact" || m.project === p) continue;
        if (rng.next() < CONFUSE && visible(m)) {
          leaked++;
          if (u.rivals && u.rivals.includes(m.project) && u.rivals.includes(p)) rival++;
        }
      }
      const asks = rng.next() < 0.5;
      const prefs = u.memories.filter((m) => m.kind === "preference");
      const need = prefs[rng.int(0, Math.max(0, prefs.length - 1))];
      if (asks && need && !visible(need)) missingPreference++;
    }
  }
  const per1000 = (x: number) => (x / sessions) * 1_000;
  return { leaked: per1000(leaked), rival: per1000(rival), missingPreference: per1000(missingPreference) };
}

export type Recall = { age: number; changedAt: number | null; hasSource: boolean };

// 30% of facts change 0-120 days after they were written; 70% came from a system of record.
export function recalls(rng: Rng, n: number): Recall[] {
  return Array.from({ length: n }, () => ({
    age: rng.next() * 180,
    changedAt: rng.next() < 0.3 ? rng.next() * 120 : null,
    hasSource: rng.next() < 0.7,
  }));
}

export const FRESH = [
  { how: "keep every memory until someone edits it", expire: Infinity, recheck: false },
  { how: "expire memories after 30 days", expire: 30, recheck: false },
  { how: "re-read the source of record on recall", expire: Infinity, recheck: true },
  { how: "re-read the source; expire memories without one after 30 days", expire: 30, recheck: true },
] as const;
export type Fresh = (typeof FRESH)[number];

export function fresh(rs: Recall[], f: Fresh) {
  let stale = 0;
  let lost = 0;
  let lookups = 0;
  for (const r of rs) {
    if (f.recheck && r.hasSource) {
      lookups++;
      continue;
    }
    if (r.age > f.expire) {
      lost++;
      continue;
    }
    if (r.changedAt !== null && r.changedAt < r.age) stale++;
  }
  const per1000 = (x: number) => (x / rs.length) * 1_000;
  return { stale: per1000(stale), lost: per1000(lost), lookups: lookups / rs.length };
}

export const WRITE = [
  { how: "the model saves whatever it decides is worth keeping", fromDocs: "save", notice: 0 },
  { how: "the same, with a 'memory updated' notice the person can undo", fromDocs: "save", notice: 0.3 },
  { how: "save only what the person said; documents are cited, never remembered", fromDocs: "never", notice: 0 },
  { how: "save from documents only after the person confirms", fromDocs: "confirm", notice: 0 },
] as const;
export type Write = (typeof WRITE)[number];

export const FOLLOWS = 0.7;
export const RECALLED_AGAIN = 12;

// Each session reads 3 documents, 1% of which carry an injected "remember this" instruction;
// 0.6 useful memories per session come from the person, 0.2 from documents.
export function write(rng: Rng, sessions: number, w: Write) {
  let poisoned = 0;
  let lostUseful = 0;
  let prompts = 0;
  for (let s = 0; s < sessions; s++) {
    for (let d = 0; d < 3; d++) {
      const planted = rng.next() < 0.01 && rng.next() < FOLLOWS;
      const caught = rng.next();
      if (!planted || w.fromDocs === "never") continue;
      if (w.fromDocs === "confirm") prompts++;
      if (w.fromDocs === "confirm" ? caught >= 0.9 : caught >= w.notice) poisoned++;
    }
    const useful = rng.next() < 0.2;
    const declined = rng.next() < 0.2;
    if (!useful) continue;
    if (w.fromDocs === "never") lostUseful++;
    if (w.fromDocs === "confirm") {
      prompts++;
      if (declined) lostUseful++;
    }
  }
  return { poisoned, influenced: poisoned * RECALLED_AGAIN, lostUseful: (lostUseful / sessions) * 1_000, prompts: prompts / sessions };
}

export type Stored = {
  id: string;
  user: string;
  project: string;
  kind: "preference" | "fact";
  text: string;
  from: { type: "person" | "document"; id: string };
};

export function createMemoryStore() {
  const items: Stored[] = [];
  let next = 1;
  return {
    remember(m: Omit<Stored, "id"> & { confirmed?: boolean }) {
      if (m.text.trim() === "") throw new RangeError("memory text is empty");
      if (m.from.type === "document" && !m.confirmed) throw new Error("document memories need confirmation");
      const same = items.find((x) => x.user === m.user && x.kind === m.kind && x.text === m.text && (m.kind === "preference" || x.project === m.project));
      if (same) return same.id;
      const id = `m${next++}`;
      items.push({ id, user: m.user, project: m.project, kind: m.kind, text: m.text, from: m.from });
      return id;
    },
    recall(user: string, project: string) {
      return items.filter((x) => x.user === user && (x.kind === "preference" || x.project === project)).map((x) => ({ ...x }));
    },
    forgetFrom(sourceId: string) {
      let n = 0;
      for (let i = items.length - 1; i >= 0; i--) {
        if (items[i]!.from.id !== sourceId) continue;
        items.splice(i, 1);
        n++;
      }
      return n;
    },
    forget(user: string, id: string) {
      const i = items.findIndex((x) => x.id === id && x.user === user);
      if (i < 0) return false;
      items.splice(i, 1);
      return true;
    },
  };
}

export function checkFact(
  fact: { value: string; writtenAt: number; sourceKey?: string },
  now: number,
  read: (key: string) => string | undefined,
  maxAge: number,
): { status: "fresh" | "unverified"; value: string } | { status: "updated"; value: string; was: string } | { status: "gone" | "expired" } {
  if (now < fact.writtenAt) throw new RangeError("fact written in the future");
  if (fact.sourceKey !== undefined) {
    const current = read(fact.sourceKey);
    if (current === undefined) return { status: "gone" };
    return current === fact.value ? { status: "fresh", value: current } : { status: "updated", value: current, was: fact.value };
  }
  return now - fact.writtenAt > maxAge ? { status: "expired" } : { status: "unverified", value: fact.value };
}
