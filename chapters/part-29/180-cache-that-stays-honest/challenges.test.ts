import { describe, expect, it } from "vitest";

describe("Challenge 1: coalesce any loader", () => {
  it("shares a call in flight for each key and forgets it afterwards, also on failure", async () => {
    // @ts-expect-error challenge
    const { coalesce } = await import("./cache-that-stays-honest.js");
    let calls = 0;
    const load = coalesce(async (key: string) => {
      calls += 1;
      if (key === "bad" && calls < 4) throw new Error("no");
      return `${key}:${calls}`;
    });
    expect(await Promise.all([load("a"), load("a"), load("b")])).toEqual(["a:1", "a:1", "b:2"]);
    await expect(load("bad")).rejects.toThrow("no");
    expect(await load("bad")).toBe("bad:4");
    expect(await load("a")).toBe("a:5");
  });
});

describe("Challenge 2: fresh, stale or gone", () => {
  it("follows stale-while-revalidate at the edges", async () => {
    // @ts-expect-error challenge
    const { freshness } = await import("./cache-that-stays-honest.js");
    const at = (now: number) => freshness({ storedAt: 100, now, maxAge: 60, staleWhileRevalidate: 30 });
    expect(at(100)).toBe("fresh");
    expect(at(159)).toBe("fresh");
    expect(at(160)).toBe("stale");
    expect(at(189)).toBe("stale");
    expect(at(190)).toBe("gone");
    expect(freshness({ storedAt: 0, now: 5, maxAge: 5, staleWhileRevalidate: 0 })).toBe("gone");
  });
});
