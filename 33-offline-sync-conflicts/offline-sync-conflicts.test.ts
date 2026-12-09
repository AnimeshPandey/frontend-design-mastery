import { describe, expect, it } from "vitest";
import { createOfflineSync } from "./offline-sync-conflicts.js";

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
