import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ParseError, readWithCast, readWithSchema, summary } from "./types-at-the-runtime-boundary.js";

const good = JSON.stringify({ id: "o1", total: 30, items: [{ sku: "a", qty: 1 }, { sku: "b", qty: 2 }], extra: true });

describe("schema", () => {
  it("returns only the declared fields of a valid payload", () => {
    const order = readWithSchema(good);
    expect(summary(order)).toBe("3 units, 30.00");
    expect(order).not.toHaveProperty("extra");
  });

  it("names the path of the first bad field", () => {
    const bad = JSON.stringify({ id: "o1", total: 30, items: [{ sku: "a", qty: "1" }] });
    expect(() => readWithSchema(bad)).toThrow(ParseError);
    expect(() => readWithSchema(bad)).toThrow("$.items[0].qty: expected finite number, got string");
  });
});

describe("cast", () => {
  it("lets text into a number and concatenates it", () => {
    const bad = JSON.stringify({ id: "o1", total: 30, items: [{ sku: "a", qty: "1" }, { sku: "b", qty: 2 }] });
    expect(summary(readWithCast(bad))).toBe("012 units, 30.00");
  });
});

it("property: a valid order round-trips and one corrupted quantity is named by its path", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const rng = mulberry32(seed);
    const items = Array.from({ length: rng.int(1, 6) }, (_, i) => ({ sku: `s${i}`, qty: rng.int(0, 9) }));
    const order = { id: `o${seed}`, total: rng.int(0, 10_000) / 100, items };
    expect(readWithSchema(JSON.stringify(order))).toEqual(order);
    const at = rng.int(0, items.length - 1);
    const corrupted = { ...order, items: items.map((item, i) => (i === at ? { ...item, qty: String(item.qty) } : item)) };
    expect(() => readWithSchema(JSON.stringify(corrupted))).toThrow(`$.items[${at}].qty`);
  }
});
