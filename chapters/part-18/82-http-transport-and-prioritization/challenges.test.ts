import { describe, expect, it } from "vitest";

describe("Challenge 1 — the Priority header", () => {
  it("parses urgency and incremental with RFC 9218 defaults", async () => {
    // @ts-expect-error challenge
    const { parsePriority } = await import("./http-transport-and-prioritization.js");
    expect(parsePriority("")).toEqual({ urgency: 3, incremental: false });
    expect(parsePriority("u=5, i")).toEqual({ urgency: 5, incremental: true });
    expect(parsePriority("i=?0,u=0")).toEqual({ urgency: 0, incremental: false });
    expect(parsePriority("u=9")).toEqual({ urgency: 3, incremental: false });
    expect(parsePriority("u=2, u=6")).toEqual({ urgency: 6, incremental: false });
    expect(parsePriority("u=1;foo=bar, i=?1, x=7")).toEqual({ urgency: 1, incremental: true });
    expect(parsePriority("u=high, i=1")).toEqual({ urgency: 3, incremental: false });
  });
});

describe("Challenge 2 — allocating one round of bandwidth", () => {
  it("serves lower urgency first, sequential streams in order, and splits the rest fairly among incremental ones", async () => {
    // @ts-expect-error challenge
    const { allocate } = await import("./http-transport-and-prioritization.js");
    const streams = [
      { id: "a", urgency: 0, incremental: false, remaining: 10 },
      { id: "b", urgency: 1, incremental: true, remaining: 5 },
      { id: "c", urgency: 1, incremental: true, remaining: 100 },
      { id: "d", urgency: 1, incremental: false, remaining: 20 },
      { id: "e", urgency: 3, incremental: true, remaining: 50 },
    ];
    expect(allocate(streams, 60)).toEqual({ a: 10, b: 5, c: 25, d: 20, e: 0 });
    expect(allocate(streams, 200)).toEqual({ a: 10, b: 5, c: 100, d: 20, e: 50 });
    expect(allocate(streams, 7)).toEqual({ a: 7, b: 0, c: 0, d: 0, e: 0 });
    const fair = [
      { id: "x", urgency: 3, incremental: true, remaining: 1 },
      { id: "y", urgency: 3, incremental: true, remaining: 4 },
      { id: "z", urgency: 3, incremental: true, remaining: 100 },
    ];
    expect(allocate(fair, 30)).toEqual({ x: 1, y: 4, z: 25 });
    expect(allocate([], 10)).toEqual({});
  });
});
