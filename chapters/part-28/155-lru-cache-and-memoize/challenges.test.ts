import { describe, expect, it } from "vitest";

describe("Challenge 1: createTtlLru", () => {
  it("forgets an entry once its time has passed", async () => {
    // @ts-expect-error challenge
    const { createTtlLru } = await import("./lru-cache-and-memoize.js");
    let now = 0;
    const cache = createTtlLru(2, 100, () => now);
    cache.set("a", 1);
    now = 99;
    expect(cache.get("a")).toBe(1);
    now = 100;
    expect(cache.get("a")).toBeUndefined();
    expect(cache.keys()).toEqual([]);
    cache.set("a", 2);
    cache.set("b", 3);
    cache.set("c", 4);
    expect(cache.keys()).toEqual(["b", "c"]);
  });
});

describe("Challenge 2: memoizeAsync", () => {
  it("shares one call between callers and never keeps a failure", async () => {
    // @ts-expect-error challenge
    const { memoizeAsync } = await import("./lru-cache-and-memoize.js");
    let calls = 0;
    const load = memoizeAsync(async (id: number) => {
      calls++;
      await null;
      if (calls === 1) throw new Error("offline");
      return `user ${id}`;
    });
    const [a, b] = [load(7), load(7)];
    await expect(a).rejects.toThrow("offline");
    await expect(b).rejects.toThrow("offline");
    expect(calls).toBe(1);
    expect(await load(7)).toBe("user 7");
    expect(await load(7)).toBe("user 7");
    expect(calls).toBe(2);
  });
});
