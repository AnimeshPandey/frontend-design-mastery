import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, keysetPage, newestFirst, pagers, readAll, timePage, type Row } from "./cursor-pagination-that-holds.js";

const row = (id: string, created: number): Row => ({ id, created });
const rows = [row("a", 1), row("c", 2), row("b", 2)];

describe("cursor pagination", () => {
  it("orders by time, then id, newest first", () => {
    expect([...rows].sort(newestFirst).map((r) => r.id)).toEqual(["c", "b", "a"]);
  });

  it("loses a tied row with a time only cursor and keeps it with time and id", () => {
    expect(timePage(rows, row("c", 2), 5).map((r) => r.id)).toEqual(["a"]);
    expect(keysetPage(rows, row("c", 2), 5).map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("round trips a cursor and rejects another query's or a damaged one", () => {
    const text = encodeCursor(row("b", 2), "open");
    expect(decodeCursor(text, "open")).toEqual(row("b", 2));
    expect(() => decodeCursor(text, "closed")).toThrow("another query");
    expect(() => decodeCursor("%%%", "open")).toThrow("bad cursor");
    const raw = (json: string) => Buffer.from(json).toString("base64url");
    expect(() => decodeCursor(raw('["open","2","b"]'), "open")).toThrow("bad cursor");
    expect(() => decodeCursor(raw("{}"), "open")).toThrow("bad cursor");
  });

  it("carries any filter text and stays safe in a query string", () => {
    const text = encodeCursor(row("b", 2), "tag:日本 🎉 >>>???");
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(text, "tag:日本 🎉 >>>???")).toEqual(row("b", 2));
  });

  it("property: every row that stays is read exactly once, whatever is added or removed", () => {
    let seed = 17;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 500; run++) {
      const start = Array.from({ length: random(12) }, (_, i) => row(`r${i}`, random(5)));
      const gone = new Set(start.filter(() => random(4) === 0).map((r) => r.id));
      const change = (all: Row[]) => [...all.filter((r) => !gone.has(r.id)), row("new", random(7))];
      const seen = readAll(start, pagers.keyset, random(4) + 1, change);
      expect(new Set(seen).size).toBe(seen.length);
      for (const r of start) if (!gone.has(r.id)) expect(seen).toContain(r.id);
    }
  });
});
