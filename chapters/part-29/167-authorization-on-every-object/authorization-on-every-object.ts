export type Role = "viewer" | "editor" | "admin";
export type Actor = { userId: string; orgId: string; role: Role };
export type Doc = { id: string; orgId: string; ownerId: string; title: string; status: "draft" | "published" };
export type Action = "read" | "update" | "delete";

export type Result<T> = { status: 200; body: T } | { status: 403 | 404 };

/** The whole policy. Anything not allowed here is refused. */
export function can(actor: Actor, action: Action, doc: Doc): boolean {
  if (doc.orgId !== actor.orgId) return false;
  if (actor.role === "admin") return true;
  if (action === "read") return doc.status === "published" || doc.ownerId === actor.userId;
  if (action === "update") return actor.role === "editor" && doc.ownerId === actor.userId;
  return false;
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

/** The fields a caller may send. Owner and organisation are never taken from a request body. */
const writable = ["title", "status"] as const;

export function createApi(docs: Map<string, Doc>): Api {
  // Every route that takes an id comes through here.
  function load(actor: Actor, action: Action, id: string): Result<Doc> {
    const doc = docs.get(id);
    // A document the caller may not see gets the same answer as one that does not exist.
    if (!doc || !can(actor, "read", doc)) return { status: 404 };
    return can(actor, action, doc) ? { status: 200, body: doc } : { status: 403 };
  }

  return {
    list: (actor) => ({ status: 200, body: [...docs.values()].filter((doc) => can(actor, "read", doc)) }),
    get(actor, id) {
      const found = load(actor, "read", id);
      return found.status === 200 ? { status: 200, body: { ...found.body } } : found;
    },
    update(actor, id, patch) {
      const found = load(actor, "update", id);
      if (found.status !== 200) return found;
      for (const field of writable) {
        if (patch[field] !== undefined) Object.assign(found.body, { [field]: patch[field] });
      }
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
