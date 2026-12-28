import { describe, expect, it } from "vitest";
import { mulberry32, type Rng } from "../../../lib/rng.js";
import { deepClone, jsonClone, loopClone, cloneDeepTree } from "./deep-clone.js";

describe("the short answers", () => {
  it("JSON changes types and drops values", () => {
    const out = jsonClone({ at: new Date(0), gone: undefined, n: NaN, tags: new Set([1]) }) as any;
    expect(out).toEqual({ at: "1970-01-01T00:00:00.000Z", n: null, tags: {} });
  });

  it("a key loop lets data choose the copy's prototype", () => {
    const parsed = JSON.parse('{"__proto__": {"admin": true}}');
    expect((loopClone(parsed) as any).admin).toBe(true);
    expect((deepClone(parsed) as any).admin).toBeUndefined();
    expect(Object.keys(deepClone(parsed))).toEqual(["__proto__"]);
  });
});

describe("deepClone", () => {
  it("keeps built in types and separates them from the original", () => {
    const source = { at: new Date(5), re: /a+/gi, by: new Map([[{ id: 1 }, [1, 2]]]), tags: new Set(["x"]) };
    const copy = deepClone(source);
    expect(copy).toEqual(source);
    expect(copy.at).not.toBe(source.at);
    [...copy.by.values()][0]!.push(3);
    expect([...source.by.values()][0]).toEqual([1, 2]);
  });

  it("keeps shared objects shared and survives a cycle", () => {
    const shared = { n: 1 };
    const source: any = { a: shared, b: shared };
    source.self = source;
    const copy = deepClone(source);
    expect(copy.a).toBe(copy.b);
    expect(copy.a).not.toBe(shared);
    expect(copy.self).toBe(copy);
  });

  it("keeps holes and objects with no prototype", () => {
    const copy = deepClone({ list: [1, , 3], bare: Object.create(null) as object });
    expect(1 in copy.list).toBe(false);
    expect(copy.list).toHaveLength(3);
    expect(Object.getPrototypeOf(copy.bare)).toBe(null);
  });

  it("refuses what it cannot copy faithfully", () => {
    class Money {}
    expect(() => deepClone({ f: () => 1 })).toThrow(TypeError);
    expect(() => deepClone(new Money())).toThrow(/Money/);
    class Tags extends Set<string> {}
    expect(() => deepClone({ tags: new Tags() })).toThrow(/Tags/);
  });
});

function random(rng: Rng, depth: number): unknown {
  const pick = depth > 2 ? rng.int(0, 2) : rng.int(0, 6);
  if (pick === 0) return rng.int(-9, 9);
  if (pick === 1) return "s".repeat(rng.int(0, 3));
  if (pick === 2) return rng.next() < 0.5 ? null : undefined;
  const items = Array.from({ length: rng.int(0, 3) }, () => random(rng, depth + 1));
  if (pick === 3) return items;
  if (pick === 4) return new Set(items);
  if (pick === 5) return new Map(items.map((v, i) => [`k${i}`, v]));
  return Object.fromEntries(items.map((v, i) => [`k${i}`, v]));
}

it("property: a clone equals its source and shares no object with it", () => {
  const objects = (value: unknown, out = new Set<object>()): Set<object> => {
    if (typeof value === "object" && value !== null) {
      out.add(value);
      const children = value instanceof Map || value instanceof Set ? [...value.values()] : Object.values(value);
      children.forEach((child) => objects(child, out));
    }
    return out;
  };
  for (let seed = 1; seed <= 200; seed++) {
    const source = random(mulberry32(seed), 0);
    const copy = deepClone(source);
    expect(copy).toStrictEqual(source);
    const originals = objects(source);
    for (const made of objects(copy)) expect(originals.has(made)).toBe(false);
  }
});

describe("cloneDeepTree", () => {
  it("copies a chain far deeper than recursion can", () => {
    type Link = { next?: Link };
    const top: Link = {};
    let tail = top;
    for (let i = 0; i < 100_000; i++) tail = tail.next = {};

    expect(() => deepClone(top)).toThrow(RangeError);
    expect(() => structuredClone(top)).toThrow(RangeError);

    let depth = 0;
    for (let link = cloneDeepTree(top); link.next; link = link.next) depth += 1;
    expect(depth).toBe(100_000);
  });

  it("keeps cycles and shared objects", () => {
    const shared = { n: 1 };
    const source: any = { a: shared, b: [shared] };
    source.self = source;
    const out = cloneDeepTree(source);
    expect(out.self).toBe(out);
    expect(out.b[0]).toBe(out.a);
    expect(out.a).not.toBe(shared);
  });

  it("refuses what it cannot copy honestly", () => {
    class List extends Array {}
    expect(() => cloneDeepTree({ run: () => 1 })).toThrow(TypeError);
    expect(() => cloneDeepTree(new List())).toThrow(TypeError);
  });
});
