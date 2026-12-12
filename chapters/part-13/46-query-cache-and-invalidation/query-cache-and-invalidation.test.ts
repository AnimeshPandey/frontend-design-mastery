import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  applyMutation,
  createQueryClient,
  invalidates,
  runCache,
  SCREENS,
  script,
  seedDb,
  type Mutation,
} from "./query-cache-and-invalidation.js";

const refetched = (m: Mutation) => {
  const db = seedDb();
  const tags = invalidates(m, db);
  return SCREENS.filter((q) => q.tags(q.run(db)).some((t) => tags.includes(t))).map((q) => q.key);
};

describe("tag invalidation", () => {
  it("rename refetches the item's list, its detail and the title search", () => {
    expect(refetched({ type: "rename", id: "t1", title: "x" })).toEqual(["list:p1", "todo:t1", "search:all"]);
  });

  it("move refetches the old list through the item tag and the new list through the list tag", () => {
    expect(refetched({ type: "move", id: "t1", to: "p2" })).toEqual(["list:p1", "list:p2", "todo:t1", "stats"]);
  });

  it("removing a missing todo invalidates nothing", () => {
    expect(invalidates({ type: "remove", id: "t99" }, seedDb())).toEqual([]);
  });

  it("property: tags leave 0 stale reads and refetch no more than invalidating everything", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const mutations = script(mulberry32(seed), 40);
      const tags = runCache(mutations, "tags");
      const all = runCache(mutations, "everything");
      expect(tags.staleReads).toBe(0);
      expect(tags.refetches).toBeLessThan(all.refetches);
      expect(all.refetches).toBe(SCREENS.length * mutations.length);
      expect(runCache(mutations, "none").staleReads).toBeGreaterThan(0);
    }
  });

  it("script mutations only target existing todos", () => {
    let db = seedDb();
    for (const m of script(mulberry32(3), 60)) {
      if ("id" in m) expect(db.todos.some((t) => t.id === m.id)).toBe(true);
      db = applyMutation(db, m);
    }
  });
});

describe("in-flight dedup", () => {
  it("shares one request while pending and starts a new one after it settles", async () => {
    const client = createQueryClient((key) => Promise.resolve(key));
    const [a, b] = await Promise.all([client.query("k"), client.query("k")]);
    expect([a, b, client.requests()]).toEqual(["k", "k", 1]);
    await client.query("k");
    expect(client.requests()).toBe(2);
  });

  it("does not share a failed request with later callers", async () => {
    let calls = 0;
    const client = createQueryClient(() => (++calls === 1 ? Promise.reject(new Error("down")) : Promise.resolve("ok")));
    await expect(client.query("k")).rejects.toThrow("down");
    await expect(client.query("k")).resolves.toBe("ok");
  });
});
