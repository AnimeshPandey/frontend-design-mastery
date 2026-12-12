import type { Rng } from "../../../lib/rng.js";

export const POPS = 20;
export const TTL = 60;
export const SWR = 300;
export const LAT = { direct: 180, edge: 20, edgeToOrigin: 150, shield: 40, shieldToOrigin: 120 };

const cdfs = new Map<number, number[]>();
export function zipf(rng: Rng, n: number): number {
  let cdf = cdfs.get(n);
  if (!cdf) {
    let sum = 0;
    cdf = Array.from({ length: n }, (_, i) => (sum += 1 / (i + 1)));
    cdf = cdf.map((x) => x / sum);
    cdfs.set(n, cdf);
  }
  const x = rng.next();
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cdf[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export type Req = { t: number; pop: number; url: string; user: number };

export function traffic(rng: Rng, n: number, seconds: number): Req[] {
  return Array.from({ length: n }, (_, k) => {
    const category = rng.next() < 0.2;
    const i = category ? zipf(rng, 50) : zipf(rng, 5_000);
    const query = rng.next() < 0.5 ? "view=grid&lang=en" : "lang=en&view=grid";
    const tracking = rng.next() < 0.3 ? `&utm_source=mail&fbclid=${rng.int(0, 1e9)}` : "";
    return { t: (k / n) * seconds, pop: rng.int(0, POPS - 1), url: `/${category ? "category" : "products"}/${i}?${query}${tracking}`, user: rng.int(0, 19_999) };
  });
}

const TRACKING = /^(utm_|fbclid$|gclid$)/;

export function normalize(url: string): string {
  const [path, query = ""] = url.split("?");
  const kept = query.split("&").filter((p) => p && !TRACKING.test(p.split("=")[0]!)).sort();
  return kept.length ? `${path}?${kept.join("&")}` : path!;
}

export type KeyMode = "raw URL" | "normalized URL" | "Vary: Cookie" | "edge variant";

export function cacheKey(r: Req, mode: KeyMode): string {
  if (mode === "raw URL") return r.url;
  const base = normalize(r.url);
  if (mode === "Vary: Cookie") return `${base}|user=${r.user}`;
  if (mode === "edge variant") return `${base}|signedIn=${r.user % 3 === 0}|country=${r.user % 5}`;
  return base;
}

export const taggedWith = (key: string, product: number) => key.startsWith(`/products/${product}?`) || key.startsWith(`/category/${product % 50}?`);

export type Options = { cdn: boolean; key: KeyMode; shield: boolean; swr: boolean; purge?: { at: number; match: (key: string) => boolean } };

export function simulate(reqs: Req[], o: Options) {
  const edges = Array.from({ length: POPS }, () => new Map<string, number>());
  const shield = new Map<string, number>();
  const originAt: number[] = [];
  const latency: number[] = [];
  let purged = 0;
  let purgeDone = !o.purge;
  const upstream = (key: string, t: number) => {
    if (!o.shield) {
      originAt.push(t);
      return LAT.edgeToOrigin;
    }
    const s = shield.get(key);
    if (s !== undefined && t - s < TTL) return LAT.shield;
    shield.set(key, t);
    originAt.push(t);
    return LAT.shield + LAT.shieldToOrigin;
  };
  for (const r of reqs) {
    if (!purgeDone && r.t >= o.purge!.at) {
      for (const cache of [...edges, shield])
        for (const key of [...cache.keys()])
          if (o.purge!.match(key)) {
            cache.delete(key);
            purged++;
          }
      purgeDone = true;
    }
    if (!o.cdn) {
      originAt.push(r.t);
      latency.push(LAT.direct);
      continue;
    }
    const key = cacheKey(r, o.key);
    const edge = edges[r.pop]!;
    const stored = edge.get(key);
    const age = stored === undefined ? Infinity : r.t - stored;
    if (age < TTL) latency.push(LAT.edge);
    else if (o.swr && age < TTL + SWR) {
      upstream(key, r.t);
      edge.set(key, r.t);
      latency.push(LAT.edge);
    } else {
      latency.push(LAT.edge + upstream(key, r.t));
      edge.set(key, r.t);
    }
  }
  const window = (from: number, to: number) => originAt.filter((t) => t >= from && t < to).length;
  return {
    edgeHitRate: latency.filter((l) => l === LAT.edge).length / reqs.length,
    origin: originAt.length,
    meanMs: latency.reduce((a, b) => a + b, 0) / reqs.length,
    waitedForOrigin: latency.filter((l) => l >= LAT.edgeToOrigin).length,
    purged,
    originBefore: o.purge ? window(o.purge.at - 10, o.purge.at) : 0,
    originAfter: o.purge ? window(o.purge.at, o.purge.at + 10) : 0,
  };
}

export function allowlistKey(raw: string, allow: string[]): string {
  const url = new URL(raw);
  const kept = [...url.searchParams].filter(([k]) => allow.includes(k)).sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1));
  const query = new URLSearchParams(kept).toString();
  return `${url.origin}${url.pathname}${query ? `?${query}` : ""}`;
}

export function createCollapsingCache(o: { ttlMs: number; fetchMs: number }) {
  const ready = new Map<string, number>();
  let fetches = 0;
  return {
    get(key: string, t: number) {
      const at = ready.get(key);
      if (at !== undefined && t < at) return { source: "waited" as const, readyAt: at };
      if (at !== undefined && t - at < o.ttlMs) return { source: "hit" as const, readyAt: t };
      fetches++;
      ready.set(key, t + o.fetchMs);
      return { source: "origin" as const, readyAt: t + o.fetchMs };
    },
    originFetches: () => fetches,
  };
}
