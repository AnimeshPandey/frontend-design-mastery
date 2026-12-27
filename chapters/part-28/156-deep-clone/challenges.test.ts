import { describe, expect, it } from "vitest";

describe("Challenge 1: cloneInstances", () => {
  it("keeps prototypes, getters and symbol keys", async () => {
    // @ts-expect-error challenge
    const { cloneInstances } = await import("./deep-clone.js");
    class Cart {
      items = [{ price: 2 }];
      get total() {
        return this.items.reduce((sum, i) => sum + i.price, 0);
      }
    }
    const tag = Symbol("tag");
    const source = Object.assign(new Cart(), { [tag]: { seen: true } });
    const copy = cloneInstances(source);
    expect(copy).toBeInstanceOf(Cart);
    copy.items[0].price = 9;
    expect([source.total, copy.total]).toEqual([2, 9]);
    expect(copy[tag]).toEqual({ seen: true });
    expect(copy[tag]).not.toBe(source[tag]);
  });
});

describe("Challenge 2: cloneViews", () => {
  it("keeps two views over one buffer looking at one new buffer", async () => {
    // @ts-expect-error challenge
    const { cloneViews } = await import("./deep-clone.js");
    const buffer = new ArrayBuffer(4);
    const source = [new Uint8Array(buffer, 0, 4), new Uint8Array(buffer, 2, 2)];
    const [all, tail] = cloneViews(source);
    expect(all.buffer).toBe(tail.buffer);
    expect(all.buffer).not.toBe(buffer);
    tail[0] = 7;
    expect([all[2], source[0]![2]]).toEqual([7, 0]);
  });
});
