import { describe, expect, it } from "vitest";
import { createOfflineSync, reconnect } from "./offline-sync-conflicts.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("OfflineSync", () => {
  it("replays outbox and skips duplicate keys", () => {
    const s = createOfflineSync();
    s.enqueue({ idempotencyKey: "a", entityId: "e", baseVersion: 0, value: "1" });
    s.enqueue({ idempotencyKey: "a", entityId: "e", baseVersion: 0, value: "1" });
    const r = s.replay();
    expect(r.applied).toBe(1);
    expect(s.serverGet("e")?.value).toBe("1");
    s.enqueue({ idempotencyKey: "a", entityId: "e", baseVersion: 1, value: "1" });
    expect(s.replay()).toEqual({ applied: 0, conflicts: 0, duplicatesSkipped: 1 });
  });

  it("counts version conflicts", () => {
    const s = createOfflineSync();
    s.setServer("doc", 5, "server");
    s.enqueue({
      idempotencyKey: "c1",
      entityId: "doc",
      baseVersion: 1,
      value: "client",
    });
    const r = s.replay();
    expect(r.conflicts).toBe(1);
    expect(s.conflictList()).toHaveLength(1);
  });
});

describe("property: replay accounts for every mutation once", () => {
  it("applied + conflicts + duplicates equals the outbox, versions advance by the applied count, and a second replay does nothing", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const s = createOfflineSync();
      const entities = ["a", "b", "c"];
      for (const e of entities) s.setServer(e, 1, `${e}0`);
      let unique = 0;
      for (let k = rng.int(1, 20); k > 0; k--) {
        const key = `m${rng.int(0, 12)}`;
        const before = s.outboxSize();
        s.enqueue({ idempotencyKey: key, entityId: entities[rng.int(0, 2)]!, baseVersion: rng.int(1, 3), value: `v${k}` });
        if (s.outboxSize() > before) unique++;
      }
      expect(s.outboxSize()).toBe(unique);
      const res = s.replay();
      expect(res.applied + res.conflicts + res.duplicatesSkipped).toBe(unique);
      const totalVersions = entities.reduce((a, e) => a + s.serverGet(e)!.version, 0);
      expect(totalVersions).toBe(entities.length + res.applied);
      expect(s.conflictList()).toHaveLength(res.conflicts);
      expect(s.replay()).toEqual({ applied: 0, conflicts: 0, duplicatesSkipped: 0 });
    }
  });
});

describe("reconnect", () => {
  it("compacts autosaves per field and counts conflicts per record or per field", () => {
    const mine = [
      { atH: 0, record: 0, field: 0, saves: 3 },
      { atH: 0, record: 0, field: 0, saves: 2 },
      { atH: 0, record: 1, field: 2, saves: 1 },
    ];
    const team = [
      { atH: 0.5, record: 0, field: 1, saves: 1 },
      { atH: 2, record: 1, field: 2, saves: 1 },
    ];
    expect(reconnect(mine, team, 1)).toEqual({ saved: 6, compacted: 2, recordConflicts: 1, fieldConflicts: 0 });
    expect(reconnect(mine, team, 3)).toEqual({ saved: 6, compacted: 2, recordConflicts: 2, fieldConflicts: 1 });
  });
});
