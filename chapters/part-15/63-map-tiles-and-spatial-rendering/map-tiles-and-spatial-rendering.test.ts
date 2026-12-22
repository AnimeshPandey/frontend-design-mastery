import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { QUEUES, createLru, loadTiles, simulatePan, tileKey, tilesInView } from "./map-tiles-and-spatial-rendering.js";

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

describe("download queue", () => {
  it("with one download at a time, queue order and cancelling decide when the new view loads", () => {
    const path: [number, number][] = [[384, 384], ...Array<[number, number]>(5).fill([384, 640])];
    const o = { frames: 6, z: 3, w: 256, h: 256, capacity: 32, latency: 1, jitter: 0, slots: 1 };
    expect(QUEUES.map((q) => loadTiles(path, { ...o, ring: q.ring, cancel: q.cancel, nearest: q.nearest }, mulberry32(1)))).toEqual([
      { lookups: 6, hits: 4, blank: 2, requests: 2, framesWithBlank: 2, cancelled: 0 },
      { lookups: 6, hits: 0, blank: 6, requests: 6, framesWithBlank: 6, cancelled: 0 },
      { lookups: 6, hits: 4, blank: 2, requests: 6, framesWithBlank: 2, cancelled: 0 },
      { lookups: 6, hits: 1, blank: 5, requests: 6, framesWithBlank: 5, cancelled: 3 },
      { lookups: 6, hits: 4, blank: 2, requests: 6, framesWithBlank: 2, cancelled: 3 },
    ]);
  });
});
