/**
 * Entity store: lists hold ids; one entity write fans out to every list view.
 */

import type { Rng } from "../../../lib/rng.js";
export type Entity = { id: string } & Record<string, unknown>;

export class EntityStore<T extends Entity = Entity> {
  protected entities = new Map<string, T>();
  protected lists = new Map<string, string[]>();

  upsert(entity: T): void {
    const prev = this.entities.get(entity.id);
    this.entities.set(entity.id, prev ? { ...prev, ...entity } : { ...entity });
  }

  upsertMany(entities: T[]): void {
    for (const e of entities) this.upsert(e);
  }

  get(id: string): T | undefined {
    const e = this.entities.get(id);
    return e ? { ...e } : undefined;
  }

  /** Replace a named list with ids (entities must already exist or be upserted). */
  setList(listKey: string, ids: string[]): void {
    this.lists.set(listKey, [...ids]);
  }

  listIds(listKey: string): string[] {
    return [...(this.lists.get(listKey) ?? [])];
  }

  /** Resolve list ids to entities; missing ids are skipped (or use tombstones later). */
  listEntities(listKey: string): T[] {
    const out: T[] = [];
    for (const id of this.listIds(listKey)) {
      const e = this.get(id);
      if (e) out.push(e);
    }
    return out;
  }

  updateEntity(id: string, patch: Partial<Omit<T, "id">>): T | undefined {
    const cur = this.entities.get(id);
    if (!cur) return undefined;
    const next = { ...cur, ...patch, id } as T;
    this.entities.set(id, next);
    return { ...next };
  }

  has(id: string): boolean {
    return this.entities.has(id);
  }

  /** Every list id either resolves or is reported missing (referential check). */
  listIntegrity(listKey: string): { ok: boolean; missing: string[] } {
    const missing: string[] = [];
    for (const id of this.listIds(listKey)) {
      if (!this.entities.has(id)) missing.push(id);
    }
    return { ok: missing.length === 0, missing };
  }
}

// Popular users appear in many lists, so draw ids with a skew towards low numbers.
export function feedLists(rng: Rng, lists: number, rows: number, users: number): number[][] {
  return Array.from({ length: lists }, () => Array.from({ length: rows }, () => Math.floor(rng.next() ** 2 * users)));
}

export const UPDATES = [
  { how: "a copy in each list, patch the list that was edited", kind: "patch-one" },
  { how: "a copy in each list, refetch every list", kind: "refetch" },
  { how: "normalized, every list subscribes to the whole store", kind: "store" },
  { how: "normalized, each row subscribes to its entity", kind: "entity" },
] as const;
export type Update = (typeof UPDATES)[number];

export function renameCost(lists: number[][], edits: [number, number][], u: Update) {
  const total = lists.reduce((a, l) => a + l.length, 0);
  const lastEdit = new Map<number, number>();
  let requests = 0;
  let rows = 0;
  for (const [li, ri] of edits) {
    const user = lists[li]![ri]!;
    const shown = lists.map((l) => l.filter((x) => x === user).length);
    const copies = shown.reduce((a, b) => a + b, 0);
    if (u.kind === "patch-one") {
      lastEdit.set(user, li);
      rows += shown[li]!;
    } else if (u.kind === "refetch") {
      requests += lists.length;
      rows += total;
    } else rows += u.kind === "store" ? total : copies;
  }
  // Only the list behind a user's latest rename shows the newest name.
  let stale = 0;
  for (const [user, li] of lastEdit) stale += lists.reduce((a, l, i) => (i === li ? a : a + l.filter((x) => x === user).length), 0);
  return { stale, requests, rows };
}

export class CompoundEntityStore {
  private entities = new Map<string, Entity>();
  private key = (type: string, id: string) => `${type}:${id}`;

  upsert(type: string, entity: Entity): void {
    const k = this.key(type, entity.id);
    this.entities.set(k, { ...this.entities.get(k), ...entity });
  }

  get(type: string, id: string): Entity | undefined {
    return this.entities.get(this.key(type, id));
  }
}

export class EntityStoreWithGc<T extends Entity = Entity> extends EntityStore<T> {
  gc(): string[] {
    const live = new Set([...this.lists.values()].flat());
    const removed = [...this.entities.keys()].filter((id) => !live.has(id));
    for (const id of removed) this.entities.delete(id);
    return removed;
  }
}
