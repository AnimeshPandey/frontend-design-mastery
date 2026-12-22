import { describe, expect, it } from "vitest";
import { createLru, simulatePan, tileKey, tilesInView } from "./map-tiles-and-spatial-rendering.js";

const keys = (ts: ReturnType<typeof tilesInView>) => ts.map(tileKey).sort();

describe("viewport to tiles", () => {
  it("wraps x across the antimeridian and stops y at the map edges", () => {
    expect(keys(tilesInView(10, 300, 300, 200, 2))).toEqual(["2/0/0", "2/0/1", "2/3/0", "2/3/1"]);
    expect(keys(tilesInView(512, 10, 256, 256, 2))).toEqual(["2/1/0", "2/2/0"]);
  });

  it("never repeats a tile when the viewport is wider than the world", () => {
    expect(keys(tilesInView(128, 128, 1024, 768, 0))).toEqual(["0/0/0"]);
  });

  it("adds a ring of tiles around the viewport", () => {
    expect(tilesInView(2048, 2048, 512, 512, 4, 1)).toHaveLength(16);
  });
});

describe("tile cache and pan", () => {
  it("evicts the least recently used tile", () => {
    const lru = createLru(2);
    lru.set("a");
    lru.set("b");
    lru.get("a");
    lru.set("c");
    expect([lru.has("a"), lru.has("b"), lru.has("c"), lru.size()]).toEqual([true, false, true, 2]);
  });

  it("property: every lookup is a hit or a blank, runs repeat exactly, and a prefetch ring never adds blanks", () => {
    for (let seed = 0; seed < 12; seed++) {
      const o = { frames: 600, z: 12, w: 1024, h: 768, capacity: 256, ring: 0, latency: 6, jitter: 6 };
      const plain = simulatePan(seed, o);
      const ringed = simulatePan(seed, { ...o, ring: 1 });
      const again = simulatePan(seed, o);
      const ok = plain.hits + plain.blank === plain.lookups && ringed.blank <= plain.blank && JSON.stringify(again) === JSON.stringify(plain);
      if (!ok) throw new Error(`seed ${seed} broke a pan invariant`);
    }
  });
});
