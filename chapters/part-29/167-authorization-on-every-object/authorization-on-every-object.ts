export type Role = "viewer" | "editor" | "admin";
export type Actor = { userId: string; orgId: string; role: Role };
export type Doc = { id: string; orgId: string; ownerId: string; title: string; status: "draft" | "published" };
export type Action = "read" | "update" | "delete";

export type Result<T> = { status: 200; body: T } | { status: 400 | 403 | 404 };

/** The whole policy. Anything not allowed here is refused. */
export function can(actor: Actor, action: Action, doc: Doc): boolean {
  if (doc.orgId !== actor.orgId) return false;
  const mayRead = doc.status === "published" || doc.ownerId === actor.userId;
  switch (actor.role) {
    case "admin":
      return action === "read" || action === "update" || action === "delete";
    case "editor":
      return action === "read" ? mayRead : action === "update" && doc.ownerId === actor.userId;
    case "viewer":
      return action === "read" && mayRead;
    default:
      return false;
  }
}

export interface Api {
  list(actor: Actor): Result<Doc[]>;
  get(actor: Actor, id: string): Result<Doc>;
  update(actor: Actor, id: string, patch: Partial<Doc>): Result<Doc>;
  remove(actor: Actor, ids: string[]): Result<string[]>;
}

/** Checks that someone is signed in, then trusts the ids and fields they send. */
export function createNaiveApi(docs: Map<string, Doc>): Api {
  return {
    // Filtered correctly, which is why the screen looks right.
    list: (actor) => ({ status: 200, body: [...docs.values()].filter((doc) => can(actor, "read", doc)) }),
    get(_actor, id) {
      const doc = docs.get(id);
      return doc ? { status: 200, body: { ...doc } } : { status: 404 };
    },
    update(actor, id, patch) {
      const doc = docs.get(id);
      if (!doc) return { status: 404 };
      if (actor.role === "viewer") return { status: 403 };
      Object.assign(doc, patch);
      return { status: 200, body: { ...doc } };
    },
    remove(actor, ids) {
      const first = docs.get(ids[0] ?? "");
      if (!first) return { status: 404 };
      if (!can(actor, "delete", first)) return { status: 403 };
      for (const id of ids) docs.delete(id);
      return { status: 200, body: ids };
    },
  };
}

/** The fields a caller may send, each with what it accepts. Owner and organisation are not among them. */
const writable: Record<string, (value: unknown) => boolean> = {
  title: (value) => typeof value === "string" && value.length > 0 && value.length <= 200,
  status: (value) => value === "draft" || value === "published",
};

export function createApi(docs: Map<string, Doc>): Api {
  // Every route that takes an id comes through here.
  function load(actor: Actor, action: Action, id: string): Result<Doc> {
    const doc = docs.get(id);
    // A document the caller may not see gets the same answer as one that does not exist.
    if (!doc || !can(actor, "read", doc)) return { status: 404 };
    return can(actor, action, doc) ? { status: 200, body: doc } : { status: 403 };
  }

  return {
    list: (actor) => ({ status: 200, body: [...docs.values()].filter((doc) => can(actor, "read", doc)).map((doc) => ({ ...doc })) }),
    get(actor, id) {
      const found = load(actor, "read", id);
      return found.status === 200 ? { status: 200, body: { ...found.body } } : found;
    },
    update(actor, id, patch) {
      const found = load(actor, "update", id);
      if (found.status !== 200) return found;
      if (typeof patch !== "object" || patch === null) return { status: 400 };
      const changes = Object.entries(patch).filter(([field]) => Object.hasOwn(writable, field));
      // One bad value and nothing is saved.
      if (changes.some(([field, value]) => !writable[field]!(value))) return { status: 400 };
      Object.assign(found.body, Object.fromEntries(changes));
      return { status: 200, body: { ...found.body } };
    },
    remove(actor, ids) {
      // Check every id before changing anything.
      for (const id of ids) {
        const found = load(actor, "delete", id);
        if (found.status !== 200) return found;
      }
      for (const id of ids) docs.delete(id);
      return { status: 200, body: ids };
    },
  };
}

export type Share = { docId: string; userId: string; expiresAt: number };

/** Challenge 1: a share adds reading, for one person and one document, until it expires. */
export function canWithShares(actor: Actor, action: Action, doc: Doc, shares: Share[], now: number): boolean {
  if (can(actor, action, doc)) return true;
  return action === "read" && shares.some((s) => s.userId === actor.userId && s.docId === doc.id && now < s.expiresAt);
}

export type Entry = { userId: string; id: string; status: number; at: number };

/** Challenge 2: users refused as not found for many different ids within one window. */
export function findProbers(entries: Entry[], limits: { windowSeconds: number; atLeast: number }): string[] {
  const byUser = new Map<string, Entry[]>();
  for (const entry of entries) {
    if (entry.status !== 404) continue;
    byUser.set(entry.userId, [...(byUser.get(entry.userId) ?? []), entry]);
  }
  const found: string[] = [];
  for (const [userId, list] of byUser) {
    const hit = list.some(
      (start) =>
        new Set(list.filter((e) => e.at >= start.at && e.at - start.at <= limits.windowSeconds).map((e) => e.id)).size >=
        limits.atLeast,
    );
    if (hit) found.push(userId);
  }
  return found.sort();
}
