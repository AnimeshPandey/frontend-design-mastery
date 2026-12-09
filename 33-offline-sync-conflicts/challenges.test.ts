import { describe, expect, it } from "vitest";

describe("Challenge 1 — LWW merge strategy", () => {
  it("last-write-wins by timestamp", async () => {
    // @ts-expect-error challenge
    const { createLwwSync } = await import("./offline-sync-conflicts.js");
    const s = createLwwSync();
    s.setServer("doc", { value: "a", ts: 1 });
    s.enqueue({ idempotencyKey: "1", entityId: "doc", value: "b", ts: 3 });
    s.replay();
    expect(s.serverGet("doc")?.value).toBe("b");
  });
});

describe("Challenge 2 — ordered outbox by dependency", () => {
  it("applies parents before children", async () => {
    // @ts-expect-error challenge
    const { createDependentOutbox } = await import("./offline-sync-conflicts.js");
    const o = createDependentOutbox();
    o.enqueue({ id: "child", dependsOn: "parent", value: "c" });
    o.enqueue({ id: "parent", dependsOn: null, value: "p" });
    expect(o.replayOrder()).toEqual(["parent", "child"]);
  });
});
