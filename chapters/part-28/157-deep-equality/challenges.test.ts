import { describe, expect, it } from "vitest";

describe("Challenge 1: equalCyclic", () => {
  it("answers for objects that refer to themselves", async () => {
    // @ts-expect-error challenge
    const { equalCyclic } = await import("./deep-equality.js");
    const ring = (n: number) => {
      const node: any = { n };
      node.next = { n, next: node };
      return node;
    };
    expect(equalCyclic(ring(1), ring(1))).toBe(true);
    expect(equalCyclic(ring(1), ring(2))).toBe(false);
    const tail = ring(1);
    tail.next.n = 5;
    expect(equalCyclic(ring(1), tail)).toBe(false);
  });
});

describe("Challenge 2: equalSets", () => {
  it("matches members by content, each one once", async () => {
    // @ts-expect-error challenge
    const { equalSets } = await import("./deep-equality.js");
    expect(equalSets(new Set([{ id: 1 }, { id: 2 }]), new Set([{ id: 2 }, { id: 1 }]))).toBe(true);
    expect(equalSets(new Set([{ id: 1 }, { id: 1 }]), new Set([{ id: 1 }, { id: 2 }]))).toBe(false);
    expect(equalSets(new Set([{ id: 1 }, { id: 2 }]), new Set([{ id: 1 }, { id: 1 }]))).toBe(false);
    expect(equalSets(new Set([1]), new Set([1, 2]))).toBe(false);
  });
});
