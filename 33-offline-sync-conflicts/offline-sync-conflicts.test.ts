import { describe, expect, it } from "vitest";
import { createOfflineSync } from "./offline-sync-conflicts.js";
import { mulberry32 } from "../lib/rng.js";

describe("OfflineSync", () => {
  it("replays outbox and skips duplicate keys", () => {
    const s = createOfflineSync();
    s.enqueue({ idempotencyKey: "a", entityId: "e", baseVersion: 0, value: "1" });
    s.enqueue({ idempotencyKey: "a", entityId: "e", baseVersion: 0, value: "1" });
    const r = s.replay();
    expect(r.applied).toBe(1);
    expect(s.serverGet("e")?.value).toBe("1");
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
