import { mulberry32 } from "../../../lib/rng.js";

export const TILE = 256;
export type Tile = { z: number; x: number; y: number };
export const tileKey = (t: Tile) => `${t.z}/${t.x}/${t.y}`;

/**
 * Tiles covering a viewport centred on (cx, cy) in world pixels at zoom z, plus `margin` rings.
 * x wraps around the antimeridian; y stops at the map's top and bottom edges.
 */
export function tilesInView(cx: number, cy: number, w: number, h: number, z: number, margin = 0): Tile[] {
  const n = 2 ** z;
  const [x0, x1] = [Math.floor((cx - w / 2) / TILE) - margin, Math.floor((cx + w / 2 - 1) / TILE) + margin];
  const [y0, y1] = [Math.max(0, Math.floor((cy - h / 2) / TILE) - margin), Math.min(n - 1, Math.floor((cy + h / 2 - 1) / TILE) + margin)];
  const seen = new Set<string>();
  const out: Tile[] = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const t = { z, x: ((x % n) + n) % n, y };
      if (!seen.has(tileKey(t))) seen.add(tileKey(t)), out.push(t);
    }
  return out;
}

/** Least-recently-used set of loaded tiles; `get` counts as a use, `has` does not. */
export function createLru(capacity: number) {
  const items = new Set<string>();
  return {
    get(key: string): boolean {
      if (!items.delete(key)) return false;
      items.add(key);
      return true;
    },
    has: (key: string) => items.has(key),
    set(key: string) {
      items.delete(key);
      items.add(key);
      if (items.size > capacity) items.delete(items.values().next().value!);
    },
    size: () => items.size,
  };
}

export type PanOptions = { frames: number; z: number; w: number; h: number; capacity: number; ring: number; latency: number; jitter: number };
export type PanResult = { lookups: number; hits: number; blank: number; requests: number; framesWithBlank: number };

/** A seeded drag-and-fling pan; tiles arrive `latency` to `latency + jitter` frames after they are requested. */
export function simulatePan(seed: number, o: PanOptions): PanResult {
  const motion = mulberry32(seed);
  const network = mulberry32(seed + 1);
  const cache = createLru(o.capacity);
  const inflight = new Map<string, number>();
  const r: PanResult = { lookups: 0, hits: 0, blank: 0, requests: 0, framesWithBlank: 0 };
  let [cx, cy] = [(2 ** o.z * TILE) / 2, (2 ** o.z * TILE) / 2];
  let [vx, vy] = [0, 0];
  const request = (key: string, f: number) => {
    if (cache.has(key) || inflight.has(key)) return;
    inflight.set(key, f + o.latency + network.int(0, o.jitter));
    r.requests++;
  };
  for (let f = 0; f < o.frames; f++) {
    for (const [key, at] of inflight)
      if (at <= f) {
        cache.set(key);
        inflight.delete(key);
      }
    if (motion.next() < 0.02) [vx, vy] = [-vx, -vy];
    vx = Math.max(-40, Math.min(40, vx + (motion.next() - 0.5) * 8));
    vy = Math.max(-40, Math.min(40, vy + (motion.next() - 0.5) * 8));
    [cx, cy] = [cx + vx, cy + vy];
    const needed = tilesInView(cx, cy, o.w, o.h, o.z);
    let blankNow = 0;
    for (const t of needed) {
      r.lookups++;
      if (cache.get(tileKey(t))) r.hits++;
      else {
        blankNow++;
        request(tileKey(t), f);
      }
    }
    r.blank += blankNow;
    if (blankNow) r.framesWithBlank++;
    if (o.ring) for (const t of tilesInView(cx, cy, o.w, o.h, o.z, o.ring)) request(tileKey(t), f);
  }
  return r;
}
