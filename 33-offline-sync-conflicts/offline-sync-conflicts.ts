/**
 * Offline outbox queue — idempotent replay, conflict counting.
 */

export type Mutation = {
  idempotencyKey: string;
  entityId: string;
  baseVersion: number;
  value: string;
};

export type Conflict = {
  entityId: string;
  clientValue: string;
  serverValue: string;
  serverVersion: number;
};

export type SyncResult = {
  applied: number;
  conflicts: number;
  duplicatesSkipped: number;
};

export type OfflineSync = {
  enqueue(m: Mutation): void;
  /** Server state snapshot for conflict detection. */
  setServer(entityId: string, version: number, value: string): void;
  replay(): SyncResult;
  outboxSize(): number;
  conflictList(): ReadonlyArray<Conflict>;
  serverGet(entityId: string): { version: number; value: string } | undefined;
};

export function createOfflineSync(): OfflineSync {
  const outbox: Mutation[] = [];
  const seenKeys = new Set<string>();
  const appliedKeys = new Set<string>();
  const server = new Map<string, { version: number; value: string }>();
  const conflicts: Conflict[] = [];

  return {
    enqueue(m) {
      if (seenKeys.has(m.idempotencyKey)) return;
      seenKeys.add(m.idempotencyKey);
      outbox.push(m);
    },
    setServer(entityId, version, value) {
      server.set(entityId, { version, value });
    },
    replay() {
      let applied = 0;
      let conflictCount = 0;
      let duplicatesSkipped = 0;
      const remaining: Mutation[] = [];

      for (const m of outbox) {
        if (appliedKeys.has(m.idempotencyKey)) {
          duplicatesSkipped++;
          continue;
        }
        const cur = server.get(m.entityId);
        if (cur && cur.version !== m.baseVersion) {
          conflictCount++;
          conflicts.push({
            entityId: m.entityId,
            clientValue: m.value,
            serverValue: cur.value,
            serverVersion: cur.version,
          });
          appliedKeys.add(m.idempotencyKey);
          continue;
        }
        const nextVersion = (cur?.version ?? m.baseVersion) + 1;
        server.set(m.entityId, { version: nextVersion, value: m.value });
        appliedKeys.add(m.idempotencyKey);
        applied++;
      }
      outbox.length = 0;
      outbox.push(...remaining);
      return { applied, conflicts: conflictCount, duplicatesSkipped };
    },
    outboxSize: () => outbox.length,
    conflictList: () => conflicts,
    serverGet: (id) => server.get(id),
  };
}
