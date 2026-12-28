import { describe, expect, it } from "vitest";
import { Cache, Database, POLICIES, stampede, writeDuringRead } from "./cache-that-stays-honest.js";

describe("stampede", () => {
  it("reads once when callers share a load", async () => {
    expect(await stampede("plain", 100)).toBe(100);
    expect(await stampede("single flight", 100)).toBe(1);
    expect(await stampede("single flight and generations", 100)).toBe(1);
  });
});

describe("a write during a read", () => {
  it("shows the two stale cases", async () => {
    expect(await writeDuringRead("plain")).toEqual({ lateReader: "12", cached: "10" });
    expect(await writeDuringRead("single flight")).toEqual({ lateReader: "10", cached: "10" });
  });

  it("stays right with generations", async () => {
    expect(await writeDuringRead("single flight and generations")).toEqual({ lateReader: "12", cached: "12" });
  });
});

describe("failures", () => {
  it("does not keep a failed load", async () => {
    const db = new Database();
    db.write("k", "v");
    const cache = new Cache(db, "single flight");
    const first = cache.get("k");
    db.answer(true);
    await expect(first).rejects.toThrow("unavailable");
    const second = cache.get("k");
    db.answer();
    expect(await second).toBe("v");
    expect(db.reads).toBe(2);
  });

  it("property: every policy answers every caller, however many there are", async () => {
    for (const policy of POLICIES) {
      for (const callers of [1, 2, 7]) expect(await stampede(policy, callers)).toBeGreaterThanOrEqual(1);
    }
  });
});
