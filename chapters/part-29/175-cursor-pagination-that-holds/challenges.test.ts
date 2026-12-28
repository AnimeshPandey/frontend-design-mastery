import { describe, expect, it } from "vitest";
import type { Row } from "./cursor-pagination-that-holds.js";

const row = (id: string, created: number): Row => ({ id, created });
// Newest first: f e d c b a. The rows d and c share a time.
const rows = [row("a", 10), row("b", 20), row("c", 40), row("d", 40), row("e", 50), row("f", 60)];
const ids = (list: Row[]) => list.map((r) => r.id);

describe("Challenge 1: the page before", () => {
  it("returns the closest newer rows, newest first", async () => {
    // @ts-expect-error challenge
    const { previousPage } = await import("./cursor-pagination-that-holds.js");
    expect(ids(previousPage(rows, row("b", 20), 2))).toEqual(["d", "c"]);
    expect(ids(previousPage(rows, row("c", 40), 2))).toEqual(["e", "d"]);
    expect(ids(previousPage(rows, row("e", 50), 2))).toEqual(["f"]);
    expect(ids(previousPage(rows, row("f", 60), 2))).toEqual([]);
  });
});

describe("Challenge 2: say whether there is more", () => {
  it("gives a next row only when another page exists", async () => {
    // @ts-expect-error challenge
    const { pageWithNext } = await import("./cursor-pagination-that-holds.js");
    const first = pageWithNext(rows, null, 3);
    expect(ids(first.rows)).toEqual(["f", "e", "d"]);
    expect(first.next.id).toBe("d");
    const second = pageWithNext(rows, first.next, 3);
    expect(ids(second.rows)).toEqual(["c", "b", "a"]);
    expect(second.next).toBeNull();
    expect(pageWithNext([], null, 3)).toEqual({ rows: [], next: null });
  });
});
