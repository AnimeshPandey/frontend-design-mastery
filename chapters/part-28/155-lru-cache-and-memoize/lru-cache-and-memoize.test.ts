import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { createLru, jsonKey, memoize, stableKey, createLinkedLru } from "./lru-cache-and-memoize.js";

describe("createLru", () => {
  it("drops the entry used longest ago, and a read counts as use", () => {
    const cache = createLru<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    expect(cache.keys()).toEqual(["a", "c"]);
    cache.set("a", 9);
    cache.set("d", 4);
    expect(cache.keys()).toEqual(["a", "d"]);
    expect(() => createLru(0)).toThrow(RangeError);
  });

  it("property: matches a slow model that keeps a list of keys", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = mulberry32(seed);
      const capacity = rng.int(1, 5);
      const cache = createLru<number, number>(capacity);
      let model: number[] = [];
      for (let step = 0; step < 80; step++) {
        const key = rng.int(0, 7);
        const touch = () => (model = [...model.filter((k) => k !== key), key].slice(-capacity));
        if (rng.next() < 0.5) {
          cache.set(key, step);
          touch();
        } else if (cache.get(key) !== undefined) touch();
        expect(cache.keys()).toEqual(model);
      }
    }
  });
});

describe("keys", () => {
  const pairs: [unknown[], unknown[]][] = [
    [[undefined], [null]],
    [[NaN], [null]],
    [[-0], [0]],
    [[{ a: undefined }], [{}]],
  ];

  it("JSON gives one key to different calls", () => {
    for (const [a, b] of pairs) expect(jsonKey(a)).toBe(jsonKey(b));
    for (const [a, b] of pairs) expect(stableKey(a)).not.toBe(stableKey(b));
    expect(stableKey([1])).not.toBe(stableKey(["1"]));
  });

  it("ignores property order and refuses what it cannot describe", () => {
    expect(stableKey({ a: 1, b: 2 })).toBe(stableKey({ b: 2, a: 1 }));
    expect(jsonKey([{ a: 1, b: 2 }])).not.toBe(jsonKey([{ b: 2, a: 1 }]));
    expect(() => stableKey([new Map()])).toThrow(TypeError);
    expect(() => stableKey([() => 1])).toThrow(TypeError);
  });
});

describe("memoize", () => {
  it("calls the function once per distinct argument list, within capacity", () => {
    let calls = 0;
    const double = memoize((n: number) => (calls++, n * 2), { capacity: 2 });
    expect([double(1), double(1), double(2), double(3), double(1)]).toEqual([2, 2, 4, 6, 2]);
    expect(calls).toBe(4);
  });

  it("remembers undefined as an answer", () => {
    let calls = 0;
    const none = memoize((_: number) => void calls++);
    none(1);
    none(1);
    expect(calls).toBe(1);
  });
});

describe("createLinkedLru", () => {
  it("property: answers like the Map version after any run of operations", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = mulberry32(seed);
      const size = rng.int(1, 5);
      const byMap = createLru<number, number>(size);
      const byList = createLinkedLru<number, number>(size);
      for (let step = 0; step < 100; step++) {
        const key = rng.int(0, 7);
        const op = rng.int(0, 2);
        if (op === 0) expect(byList.get(key)).toBe(byMap.get(key));
        else if (op === 1) for (const cache of [byMap, byList]) cache.set(key, step);
        else for (const cache of [byMap, byList]) cache.delete(key);
        expect(byList.keys()).toEqual(byMap.keys());
      }
    }
  });
});
