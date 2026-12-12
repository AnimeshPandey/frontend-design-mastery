import { mulberry32 } from "../../../lib/rng.js";

export const TILE = 256;
export type Tile = { z: number; x: number; y: number };
export const tileKey = (t: Tile) => `${t.z}/${t.x}/${t.y}`;

/**
 * Tiles covering a viewport centred on (cx, cy) in world pixels at zoom z, plus `margin` rings.
 * x wraps around the antimeridian; y stops at the poles.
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

const MAX_LAT = 85.0511287798066;

export function lonLatToWorld(lon: number, lat: number, z: number): [number, number] {
  const size = TILE * 2 ** z;
  const phi = (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 180;
  return [((lon + 180) / 360) * size, ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * size];
}

export function worldToLonLat(x: number, y: number, z: number): [number, number] {
  const size = TILE * 2 ** z;
  return [(x / size) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI];
}

export function lonLatToTile(lon: number, lat: number, z: number): Tile {
  const n = 2 ** z;
  const [x, y] = lonLatToWorld(lon, lat, z);
  return { z, x: Math.min(n - 1, Math.floor(x / TILE)), y: Math.min(n - 1, Math.max(0, Math.floor(y / TILE))) };
}

export type Label = { id: number; x: number; y: number; w: number; h: number; priority: number };

/** Highest priority first, ties by id; a grid of 64-pixel cells keeps collision checks local. */
export function placeLabels(labels: Label[]): number[] {
  const CELL = 64;
  const grid = new Map<string, Label[]>();
  const cells = (l: Label) => {
    const out: string[] = [];
    for (let i = Math.floor(l.x / CELL); i <= Math.floor((l.x + l.w) / CELL); i++)
      for (let j = Math.floor(l.y / CELL); j <= Math.floor((l.y + l.h) / CELL); j++) out.push(`${i},${j}`);
    return out;
  };
  const hit = (a: Label, b: Label) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const kept: number[] = [];
  for (const l of [...labels].sort((a, b) => b.priority - a.priority || a.id - b.id)) {
    if (cells(l).some((c) => grid.get(c)?.some((o) => hit(o, l)))) continue;
    for (const c of cells(l)) (grid.get(c) ?? grid.set(c, []).get(c)!).push(l);
    kept.push(l.id);
  }
  return kept.sort((a, b) => a - b);
}
