import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "vitest";
import { mulberry32, type Rng } from "../../../lib/rng.js";
import { deepEqual, jsonEqual, loopEqual, firstDifference } from "./deep-equality.js";

describe("the short answers", () => {
  it("text compare depends on key order", () => {
    expect(jsonEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(false);
    expect(deepEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
  });

  it("a one sided key loop misses extra keys", () => {
    expect(loopEqual({ a: 1 }, { a: 1, b: 2 })).toBe(true);
    expect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });
});

describe("deepEqual", () => {
  it("tells a missing key from an undefined one, and a hole from undefined", () => {
    expect(deepEqual({ a: undefined }, {})).toBe(false);
    expect(deepEqual({ a: undefined }, { b: undefined })).toBe(false);
    expect(deepEqual([1, , 3], [1, undefined, 3])).toBe(false);
  });

  it("compares built in types by content and by type", () => {
    expect(deepEqual(new Date(1), new Date(1))).toBe(true);
    expect(deepEqual(new Date(1), new Date(2))).toBe(false);
    expect(deepEqual(new Map([["a", [1]]]), new Map([["a", [1]]]))).toBe(true);
    expect(deepEqual(new Set([1, 2]), new Set([2, 1]))).toBe(true);
    expect(deepEqual([], {})).toBe(false);
    expect(deepEqual(Object.create(null), {})).toBe(false);
  });
});

function random(rng: Rng, depth: number): unknown {
  const pick = depth > 2 ? rng.int(0, 1) : rng.int(0, 5);
  if (pick === 0) return [0, -0, NaN, 1, "1", null, undefined, true][rng.int(0, 7)];
  if (pick === 1) return rng.int(0, 2);
  const items = Array.from({ length: rng.int(0, 2) }, () => random(rng, depth + 1));
  if (pick === 2) return items;
  if (pick === 3) return new Set(items.filter((v) => typeof v !== "object" || v === null));
  if (pick === 4) return new Map(items.map((v, i) => [i, v]));
  return Object.fromEntries(items.map((v, i) => [`k${rng.int(0, 2) + i}`, v]));
}

it("property: agrees with Node's isDeepStrictEqual on small random pairs", () => {
  let equalPairs = 0;
  for (let seed = 1; seed <= 3000; seed++) {
    const a = random(mulberry32(seed), 0);
    const b = random(mulberry32(seed % 3 ? seed : seed + 1), 0);
    const mine = deepEqual(a, b);
    expect(mine).toBe(isDeepStrictEqual(a, b));
    if (mine) equalPairs++;
  }
  expect(equalPairs).toBeGreaterThan(1000);
});

describe("firstDifference", () => {
  it("names the path, and agrees with deepEqual about whether there is one", () => {
    const saved = { user: { tags: ["a", "b"], age: 30 } };
    expect(firstDifference(saved, { user: { tags: ["a", "c"], age: 30 } })).toBe("value.user.tags[1]");
    expect(firstDifference(saved, { user: { tags: ["a", "b"] } })).toBe("value.user.age");
    expect(firstDifference([1], [1, , ])).toBe("value.length");
    // A hidden key does not stand in for a listed one.
    const hidden = Object.defineProperty({ y: 2 }, "x", { value: 1 });
    expect(deepEqual({ x: 1 }, hidden)).toBe(false);
    expect(firstDifference({ x: 1 }, hidden)).toBe("value.x");
    const values: unknown[] = [0, -0, NaN, "a", null, undefined, {}, { a: 1 }, { a: undefined }, [], [1], [, ], new Date(0), new Set([1])];
    for (const a of values) for (const b of values) expect(firstDifference(a, b) === null).toBe(deepEqual(a, b));
  });
});
