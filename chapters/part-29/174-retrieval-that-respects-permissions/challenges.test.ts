import { describe, expect, it } from "vitest";
import type { Doc } from "./retrieval-that-respects-permissions.js";

const user = { tenant: "a", groups: ["staff"] };
const doc = (id: string, tenant: string, x: number): Doc => ({ id, tenant, groups: ["staff"], vector: [x, 1 - x] });
// Ten documents of another tenant rank above the two this user may read.
const docs = [
  ...Array.from({ length: 10 }, (_, i) => doc(`b${i}`, "b", 0.99 - i * 0.01)),
  doc("a1", "a", 0.6),
  doc("a2", "a", 0.5),
];

describe("Challenge 1: keep scanning until there are enough, within a budget", () => {
  it("reads in batches and says whether it finished", async () => {
    // @ts-expect-error challenge
    const { searchInBatches } = await import("./retrieval-that-respects-permissions.js");
    const ids = (r: { hits: Doc[] }) => r.hits.map((d) => d.id);
    const full = searchInBatches(docs, user, [1, 0], { k: 2, batch: 4, budget: 100 });
    expect([ids(full), full.scanned, full.complete]).toEqual([["a1", "a2"], 12, true]);
    const short = searchInBatches(docs, user, [1, 0], { k: 2, batch: 4, budget: 8 });
    expect([ids(short), short.scanned, short.complete]).toEqual([[], 8, false]);
    const early = searchInBatches(docs, user, [1, 0], { k: 1, batch: 4, budget: 100 });
    expect([ids(early), early.scanned, early.complete]).toEqual([["a1"], 12, true]);
    const none = searchInBatches([], user, [1, 0], { k: 1, batch: 4, budget: 100 });
    expect([ids(none), none.scanned, none.complete]).toEqual([[], 0, true]);
  });
});

describe("Challenge 2: forget answers when a document changes", () => {
  it("drops every answer that used the document", async () => {
    // @ts-expect-error challenge
    const { createSourceCache } = await import("./retrieval-that-respects-permissions.js");
    const cache = createSourceCache();
    cache.set("q1", "one", ["d1", "d2"]);
    cache.set("q2", "two", ["d2"]);
    cache.set("q3", "three", ["d3"]);
    expect(cache.get("q1")).toBe("one");
    expect(cache.forget("d2")).toBe(2);
    expect([cache.get("q1"), cache.get("q2"), cache.get("q3")]).toEqual([undefined, undefined, "three"]);
    expect(cache.forget("d2")).toBe(0);
    cache.set("q1", "again", ["d1"]);
    cache.set("q1", "newer", ["d4"]);
    expect(cache.forget("d1")).toBe(0);
    expect(cache.get("q1")).toBe("newer");
  });
});
