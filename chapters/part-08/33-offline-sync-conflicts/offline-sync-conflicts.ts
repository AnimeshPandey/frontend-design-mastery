/**
 * Offline outbox queue — idempotent replay, conflict counting.
 */

import type { Rng } from "../../../lib/rng.js";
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

export const RECORDS = 200;
export const FIELDS = 8;
export type Edit = { atH: number; record: number; field: number; saves: number };

// A few records are hot; an edit autosaves several times while the user types.
const pick = (rng: Rng) => ({ record: Math.floor(rng.next() ** 2 * RECORDS), field: Math.floor(rng.next() * FIELDS) });

export function userEdits(rng: Rng, n: number): Edit[] {
  return Array.from({ length: n }, () => ({ atH: 0, ...pick(rng), saves: 1 + Math.floor(-Math.log(1 - rng.next()) * 4) }));
}

export function teamEdits(rng: Rng, perHour: number, hours: number): Edit[] {
  const out: Edit[] = [];
  for (let t = 0; t < hours; t += -Math.log(1 - rng.next()) / perHour) out.push({ atH: t, ...pick(rng), saves: 1 });
  return out;
}

export function reconnect(user: Edit[], team: Edit[], offlineH: number) {
  const seen = team.filter((e) => e.atH < offlineH);
  const records = new Set(seen.map((e) => e.record));
  const cells = new Set(seen.map((e) => e.record * FIELDS + e.field));
  const compacted = [...new Set(user.map((e) => e.record * FIELDS + e.field))];
  return {
    saved: user.reduce((a, e) => a + e.saves, 0),
    compacted: compacted.length,
    recordConflicts: compacted.filter((c) => records.has(Math.floor(c / FIELDS))).length,
    fieldConflicts: compacted.filter((c) => cells.has(c)).length,
  };
}

export function createLwwSync() {
  const server = new Map<string, { value: string; ts: number }>();
  const outbox: { idempotencyKey: string; entityId: string; value: string; ts: number }[] = [];
  const seen = new Set<string>();
  return {
    setServer(entityId: string, record: { value: string; ts: number }) {
      server.set(entityId, { ...record });
    },
    enqueue(m: { idempotencyKey: string; entityId: string; value: string; ts: number }) {
      outbox.push({ ...m });
    },
    replay() {
      let applied = 0;
      let discarded = 0;
      let duplicatesSkipped = 0;
      for (const m of outbox.splice(0)) {
        if (seen.has(m.idempotencyKey)) {
          duplicatesSkipped++;
          continue;
        }
        seen.add(m.idempotencyKey);
        const current = server.get(m.entityId);
        if (current && current.ts >= m.ts) discarded++;
        else {
          server.set(m.entityId, { value: m.value, ts: m.ts });
          applied++;
        }
      }
      return { applied, discarded, duplicatesSkipped };
    },
    serverGet: (entityId: string) => server.get(entityId),
  };
}

export function createDependentOutbox() {
  const items: { id: string; dependsOn: string | null; value: string }[] = [];
  return {
    enqueue(m: { id: string; dependsOn: string | null; value: string }) {
      items.push({ ...m });
    },
    replayOrder(): string[] {
      const ids = new Set(items.map((m) => m.id));
      const done = new Set<string>();
      const order: string[] = [];
      while (order.length < items.length) {
        const ready = items.find(
          (m) => !done.has(m.id) && (m.dependsOn === null || done.has(m.dependsOn) || !ids.has(m.dependsOn)),
        );
        if (!ready) throw new Error("outbox has a dependency cycle");
        done.add(ready.id);
        order.push(ready.id);
      }
      return order;
    },
  };
}
