import { describe, expect, it } from "vitest";

describe("Challenge 1 — structural sharing", () => {
  it("keeps references for unchanged subtrees", async () => {
    // @ts-expect-error challenge
    const { replaceEqualDeep } = await import("./query-cache-and-invalidation.js");
    const prev = { items: [{ id: 1, t: "a" }, { id: 2, t: "b" }], meta: { page: 1 } };
    const next = { items: [{ id: 1, t: "a" }, { id: 2, t: "B" }], meta: { page: 1 } };
    const out = replaceEqualDeep(prev, next);
    expect(out).toEqual(next);
    expect(out).not.toBe(prev);
    expect(out.items[0]).toBe(prev.items[0]);
    expect(out.items[1]).not.toBe(prev.items[1]);
    expect(out.meta).toBe(prev.meta);
    expect(replaceEqualDeep(prev, structuredClone(prev))).toBe(prev);
  });
});

describe("Challenge 2 — infinite query invalidation", () => {
  it("refetches loaded pages with fresh cursors, so an insert at the top leaves no duplicates", async () => {
    // @ts-expect-error challenge
    const { createInfiniteQuery } = await import("./query-cache-and-invalidation.js");
    let rows = Array.from({ length: 30 }, (_, i) => `r${i}`);
    const q = createInfiniteQuery((cursor: number) => ({
      items: rows.slice(cursor, cursor + 10),
      next: cursor + 10 < rows.length ? cursor + 10 : null,
    }));
    q.fetchNext();
    q.fetchNext();
    expect(q.items()).toHaveLength(20);
    rows = ["new", ...rows];
    q.invalidate();
    const items = q.items();
    expect(items).toHaveLength(20);
    expect(new Set(items).size).toBe(20);
    expect(items[0]).toBe("new");
    expect(items[19]).toBe("r18");
  });
});
