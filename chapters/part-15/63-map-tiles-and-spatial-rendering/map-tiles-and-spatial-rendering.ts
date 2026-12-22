import type { Rng } from "../../../lib/rng.js";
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

export const MAX_REQUESTS = 6;

export const QUEUES = [
  { how: "no prefetch, in request order", ring: 0, cancel: false, nearest: false },
  { how: "1-tile ring, in request order", ring: 1, cancel: false, nearest: false },
  { how: "1-tile ring, nearest the centre first", ring: 1, cancel: false, nearest: true },
  { how: "1-tile ring, cancel tiles that leave the ring", ring: 1, cancel: true, nearest: false },
  { how: "1-tile ring, cancel, nearest the centre first", ring: 1, cancel: true, nearest: true },
] as const;
export type Queue = (typeof QUEUES)[number];

export type PanOptions = { frames: number; z: number; w: number; h: number; capacity: number; ring: number; latency: number; jitter: number; slots?: number; cancel?: boolean; nearest?: boolean };
export type PanResult = { lookups: number; hits: number; blank: number; requests: number; framesWithBlank: number; cancelled: number };

/** A seeded drag-and-fling path of viewport centres, one per frame. */
export function panPath(seed: number, frames: number, z: number): [number, number][] {
  const motion = mulberry32(seed);
  let [cx, cy] = [(2 ** z * TILE) / 2, (2 ** z * TILE) / 2];
  let [vx, vy] = [0, 0];
  const path: [number, number][] = [];
  for (let f = 0; f < frames; f++) {
    if (motion.next() < 0.02) [vx, vy] = [-vx, -vy];
    vx = Math.max(-40, Math.min(40, vx + (motion.next() - 0.5) * 8));
    vy = Math.max(-40, Math.min(40, vy + (motion.next() - 0.5) * 8));
    [cx, cy] = [cx + vx, cy + vy];
    path.push([cx, cy]);
  }
  return path;
}

/** Moves the view along `path`; a tile arrives `latency` to `latency + jitter` frames after its download starts, `slots` downloads at a time. */
export function loadTiles(path: [number, number][], o: PanOptions, network: Rng): PanResult {
  const cache = createLru(o.capacity);
  const inflight = new Map<string, number>();
  let queue = new Map<string, Tile>();
  const r: PanResult = { lookups: 0, hits: 0, blank: 0, requests: 0, framesWithBlank: 0, cancelled: 0 };
  // Re-setting a queued key keeps its place, so the queue stays first come, first served.
  const request = (t: Tile) => {
    if (!cache.has(tileKey(t)) && !inflight.has(tileKey(t))) queue.set(tileKey(t), t);
  };
  path.forEach(([cx, cy], f) => {
    for (const [key, at] of inflight)
      if (at <= f) {
        cache.set(key);
        inflight.delete(key);
      }
    const needed = tilesInView(cx, cy, o.w, o.h, o.z);
    let blankNow = 0;
    for (const t of needed) {
      r.lookups++;
      if (cache.get(tileKey(t))) r.hits++;
      else {
        blankNow++;
        request(t);
      }
    }
    r.blank += blankNow;
    if (blankNow) r.framesWithBlank++;
    const wanted = o.ring ? tilesInView(cx, cy, o.w, o.h, o.z, o.ring) : needed;
    wanted.forEach(request);
    if (o.cancel) {
      const keep = new Set(wanted.map(tileKey));
      for (const key of [...queue.keys(), ...inflight.keys()]) if (!keep.has(key) && (queue.delete(key) || inflight.delete(key))) r.cancelled++;
    }
    const far = (t: Tile) => Math.hypot((t.x + 0.5) * TILE - cx, (t.y + 0.5) * TILE - cy);
    if (o.nearest) queue = new Map([...queue].sort(([, a], [, b]) => far(a) - far(b)));
    for (const [key] of queue) {
      if (inflight.size >= (o.slots ?? Infinity)) break;
      queue.delete(key);
      inflight.set(key, f + o.latency + network.int(0, o.jitter));
      r.requests++;
    }
  });
  return r;
}

export function simulatePan(seed: number, o: PanOptions): PanResult {
  return loadTiles(panPath(seed, o.frames, o.z), o, mulberry32(seed + 1));
}
