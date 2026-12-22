import { describe, expect, it } from "vitest";
import { EntityStore, UPDATES, renameCost } from "./normalized-cache.js";

describe("EntityStore", () => {
  it("one updateEntity is visible from every list that references the id", () => {
    const store = new EntityStore<{ id: string; n: number }>();
    store.upsert({ id: "a", n: 1 });
    store.setList("x", ["a"]);
    store.setList("y", ["a"]);
    store.updateEntity("a", { n: 7 });
    expect(store.listEntities("x")[0]?.n).toBe(7);
    expect(store.listEntities("y")[0]?.n).toBe(7);
  });

  it("list ids always resolve or report missing (property)", () => {
    const store = new EntityStore<{ id: string; v: string }>();
    const ids = ["1", "2", "3", "4", "5"];
    for (const id of ids) store.upsert({ id, v: id });
    store.setList("all", ids);
    store.setList("partial", ["1", "missing", "3"]);
    expect(store.listIntegrity("all")).toEqual({ ok: true, missing: [] });
    const bad = store.listIntegrity("partial");
    expect(bad.ok).toBe(false);
    expect(bad.missing).toEqual(["missing"]);
    expect(store.listEntities("partial").map((e) => e.id)).toEqual(["1", "3"]);
  });
});

describe("renameCost", () => {
  it("counts stale copies, refetches and re-rendered rows per update strategy", () => {
    const lists = [
      [1, 2],
      [1, 3],
    ];
    const edits: [number, number][] = [
      [0, 0],
      [1, 1],
    ];
    expect(UPDATES.map((u) => renameCost(lists, edits, u))).toEqual([
      { stale: 1, requests: 0, rows: 2 },
      { stale: 0, requests: 4, rows: 8 },
      { stale: 0, requests: 0, rows: 8 },
      { stale: 0, requests: 0, rows: 3 },
    ]);
  });

  it("counts each stale copy once when a user is renamed again from another list", () => {
    expect(renameCost([[1], [1], [1]], [[0, 0], [1, 0]], UPDATES[0]).stale).toBe(2);
  });
});
