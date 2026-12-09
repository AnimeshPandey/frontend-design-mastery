/**
 * Challenges for chapter 09.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — compound keys", () => {
  it("stores entities under type+id compound keys", async () => {
    // @ts-expect-error challenge export
    const { CompoundEntityStore } = await import("./normalized-cache.js");
    const s = new CompoundEntityStore();
    s.upsert("user", { id: "1", name: "A" });
    s.upsert("post", { id: "1", title: "Hello" });
    expect(s.get("user", "1")?.name).toBe("A");
    expect(s.get("post", "1")?.title).toBe("Hello");
  });
});

describe("Challenge 2 — GC unreferenced entities", () => {
  it("deletes entities not referenced by any list", async () => {
    // @ts-expect-error challenge export
    const { EntityStoreWithGc } = await import("./normalized-cache.js");
    const s = new EntityStoreWithGc();
    s.upsert({ id: "keep", x: 1 });
    s.upsert({ id: "drop", x: 2 });
    s.setList("main", ["keep"]);
    const removed = s.gc();
    expect(removed).toContain("drop");
    expect(s.get("keep")).toBeTruthy();
    expect(s.get("drop")).toBeUndefined();
  });
});
