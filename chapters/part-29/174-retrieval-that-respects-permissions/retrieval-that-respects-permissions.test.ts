import { describe, expect, it } from "vitest";
import { canRead, confirm, createCache, filterAfter, filterFirst, scopeKey, type Doc } from "./retrieval-that-respects-permissions.js";

const doc = (id: string, tenant: string, groups: string[], x: number): Doc => ({ id, tenant, groups, vector: [x, 1 - x] });
const user = { tenant: "a", groups: ["staff"] };
const docs = [doc("other", "b", ["staff"], 1), doc("secret", "a", ["finance"], 0.99), doc("mine", "a", ["staff"], 0.8)];

describe("permissions in retrieval", () => {
  it("needs both the tenant and a group", () => {
    expect(docs.map((d) => canRead(user, d))).toEqual([false, false, true]);
  });
  it("loses readable results when it filters after ranking", () => {
    expect(filterAfter(docs, user, [1, 0], 2)).toEqual([]);
    expect(filterFirst(docs, user, [1, 0], 2).map((d) => d.id)).toEqual(["mine"]);
  });
  it("keys a cache by scope, not by the order of groups", () => {
    expect(scopeKey({ tenant: "a", groups: ["y", "x"] })).toBe(scopeKey({ tenant: "a", groups: ["x", "y"] }));
    expect(scopeKey({ tenant: "a", groups: ["x"] })).not.toBe(scopeKey({ tenant: "b", groups: ["x"] }));
    const cache = createCache();
    cache("k", () => "first");
    expect(cache("k", () => "second")).toBe("first");
  });
  it("drops a hit that the source no longer allows", () => {
    const hits = filterFirst(docs, user, [1, 0], 3);
    expect(confirm(hits, user, new Map())).toEqual([]);
    expect(confirm(hits, user, new Map(docs.map((d) => [d.id, d])))).toEqual(hits);
  });
  it("property: filtering first returns only readable documents, and as many as exist up to k", () => {
    let seed = 11;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 500; run++) {
      const many = Array.from({ length: random(12) }, (_, i) =>
        doc(`d${i}`, "ab"[random(2)]!, [["staff"], ["finance"], ["staff", "finance"]][random(3)]!, random(10) / 10 + 0.05),
      );
      const k = random(4) + 1;
      const hits = filterFirst(many, user, [1, 0], k);
      expect(hits.every((d) => canRead(user, d))).toBe(true);
      expect(hits.length).toBe(Math.min(k, many.filter((d) => canRead(user, d)).length));
    }
  });
});
