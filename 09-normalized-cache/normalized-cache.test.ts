import { describe, expect, it } from "vitest";
import { EntityStore } from "./normalized-cache.js";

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
