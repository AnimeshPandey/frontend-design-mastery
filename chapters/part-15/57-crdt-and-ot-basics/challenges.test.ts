import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { createRga } from "./crdt-and-ot-basics.js";

describe("Challenge 1 — tombstone garbage collection", () => {
  it("removes a tombstone only once every replica has seen the delete and nothing hangs off it", async () => {
    // @ts-expect-error challenge
    const { createRgaWithGc } = await import("./crdt-and-ot-basics.js");
    const a = createRgaWithGc(0, "abc");
    const b = createRgaWithGc(1, "abc");
    const del = a.delete(2);
    expect(a.gc([a.seen(), b.seen()])).toBe(0);
    b.apply(del);
    expect(a.gc([a.seen(), b.seen()])).toBe(1);
    expect([a.text(), a.tombstones()]).toEqual(["ab", 0]);

    const ins = a.insert(2, "x");
    b.apply(ins);
    const del2 = a.delete(1);
    b.apply(del2);
    expect(a.gc([a.seen(), b.seen()])).toBe(0);
    expect([a.text(), a.tombstones()]).toEqual(["ax", 1]);
  });
});

describe("Challenge 2 — interleaving anomaly check", () => {
  it("detects interleaved words, and the CRDT never interleaves concurrent typing", async () => {
    // @ts-expect-error challenge
    const { interleaves } = await import("./crdt-and-ot-basics.js");
    expect(interleaves("hweolrllod", "hello", "world")).toBe(true);
    expect(interleaves("worldhello", "hello", "world")).toBe(false);
    expect(interleaves("hello world", "hello", "world")).toBe(false);
    const rng = mulberry32(3);
    const words = ["alpha", "bravo", "delta", "omega", "sigma"];
    for (let i = 0; i < 50; i++) {
      const [w1, w2] = [words[rng.int(0, 4)]!, words[rng.int(0, 4)]!.toUpperCase()];
      const a = createRga(0, "[]");
      const b = createRga(1, "[]");
      const opsA = [...w1].map((ch, k) => a.insert(1 + k, ch));
      const opsB = [...w2].map((ch, k) => b.insert(1 + k, ch));
      opsB.forEach((op) => a.apply(op));
      opsA.forEach((op) => b.apply(op));
      expect(a.text()).toBe(b.text());
      expect(interleaves(a.text(), w1, w2)).toBe(false);
    }
  });
});
