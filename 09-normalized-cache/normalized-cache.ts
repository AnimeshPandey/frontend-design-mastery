/**
 * Entity store: lists hold ids; one entity write fans out to every list view.
 */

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
