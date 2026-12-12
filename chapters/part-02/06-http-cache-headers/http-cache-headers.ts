/**
 * Browser-ish HTTP cache policy: freshness via max-age, validation via ETag.
 */

import type { Rng } from "../../../lib/rng.js";
export type CacheOutcome = "HIT" | "STALE" | "MISS" | "REVALIDATE";

export type CacheRequest = {
  url: string;
  method?: string;
  headers?: Record<string, string>;
};

export type StoredResponse = {
  url: string;
  status: number;
  headers: Record<string, string>;
  /** Wall time when the response was stored. */
  storedAt: number;
  body?: unknown;
};

export type EvaluateResult = {
  outcome: CacheOutcome;
  ageMs: number;
  maxAgeMs: number | null;
  etag?: string;
};

function header(headers: Record<string, string> | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const want = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === want) return v;
  }
  return undefined;
}

function parseCacheControl(value: string | undefined): {
  noStore: boolean;
  noCache: boolean;
  maxAgeSec: number | null;
} {
  if (!value) return { noStore: false, noCache: false, maxAgeSec: null };
  const parts = value.split(",").map((p) => p.trim().toLowerCase());
  let maxAgeSec: number | null = null;
  let noStore = false;
  let noCache = false;
  for (const p of parts) {
    if (p === "no-store") noStore = true;
    if (p === "no-cache") noCache = true;
    const m = /^max-age=(\d+)$/.exec(p);
    if (m) maxAgeSec = Number(m[1]);
  }
  return { noStore, noCache, maxAgeSec };
}

export class CachePolicy {
  /**
   * Decide whether a stored response can satisfy `request` at `now`.
   * - MISS: nothing stored, unsafe method, or no-store
   * - HIT: fresh within max-age
   * - REVALIDATE: no-cache or has validators while stale (caller should conditional GET)
   * - STALE: expired with no validator
   */
  evaluate(request: CacheRequest, stored: StoredResponse | null, now: number): EvaluateResult {
    const method = (request.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      return { outcome: "MISS", ageMs: 0, maxAgeMs: null };
    }
    if (!stored || stored.url !== request.url) {
      return { outcome: "MISS", ageMs: 0, maxAgeMs: null };
    }

    const cc = parseCacheControl(header(stored.headers, "cache-control"));
    if (cc.noStore) {
      return { outcome: "MISS", ageMs: 0, maxAgeMs: null };
    }

    const ageMs = Math.max(0, now - stored.storedAt);
    const maxAgeMs = cc.maxAgeSec === null ? null : cc.maxAgeSec * 1000;
    const etag = header(stored.headers, "etag");
    const fresh = maxAgeMs !== null && ageMs <= maxAgeMs;

    if (cc.noCache) {
      return { outcome: "REVALIDATE", ageMs, maxAgeMs, etag };
    }
    if (fresh) {
      return { outcome: "HIT", ageMs, maxAgeMs, etag };
    }
    if (etag || header(stored.headers, "last-modified")) {
      return { outcome: "REVALIDATE", ageMs, maxAgeMs, etag };
    }
    return { outcome: "STALE", ageMs, maxAgeMs, etag };
  }
}

export function evaluate(
  request: CacheRequest,
  stored: StoredResponse | null,
  now: number,
): EvaluateResult {
  return new CachePolicy().evaluate(request, stored, now);
}

export type View = { user: number; at: number; route: number };

// Hours of the day: a session about every 3 hours, with page views about 2 minutes apart.
export function views(rng: Rng, users: number, hours: number): View[] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  const out: View[] = [];
  for (let user = 0; user < users; user++) {
    for (let start = rng.next() * 3; start < hours; start += exp(3)) {
      let at = start;
      do {
        out.push({ user, at, route: Math.floor(rng.next() * 10) });
        at += exp(2 / 60);
      } while (rng.next() < 0.8 && at < hours);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export const DEPLOYS = [6, 12, 18];
const HTML_KB = 30;
const ASSET_KB = 50;
const REVALIDATE_KB = 0.3;

export const releaseAt = (t: number) => DEPLOYS.filter((d) => d <= t).length;

// Asset 0 is the app shell and changes every deploy; deploy k also changes route asset k.
export const assetVersion = (asset: number, release: number) =>
  asset === 0 ? release : DEPLOYS.slice(0, release).filter((_, k) => k + 1 === asset).length;

const routeAssets = (route: number) => [0, 1 + (route % 9), 1 + ((route + 1) % 9), 1 + ((route + 2) % 9)];

export const POLICIES = [
  { how: "max-age=1 hour on everything, file names without hashes", htmlH: 1, assetH: 1, hashed: false },
  { how: "no-cache on everything", htmlH: 0, assetH: 0, hashed: false },
  { how: "hashed assets immutable for a year, HTML no-cache", htmlH: 0, assetH: Infinity, hashed: true },
  { how: "hashed assets immutable, HTML max-age=10 minutes", htmlH: 1 / 6, assetH: Infinity, hashed: true },
] as const;
export type Policy = (typeof POLICIES)[number];

type Entry = { version: number; at: number };

export function deployDay(vs: View[], p: Policy) {
  const caches = new Map<number, Map<string, Entry>>();
  let requests = 0;
  let kb = 0;
  let outdated = 0;
  let mixed = 0;
  const fetch = (cache: Map<string, Entry>, key: string, live: number, size: number, maxAgeH: number, t: number) => {
    const e = cache.get(key);
    if (e && t - e.at < maxAgeH) return e.version;
    requests++;
    kb += e && e.version === live ? REVALIDATE_KB : size;
    cache.set(key, { version: live, at: t });
    return live;
  };
  for (const v of vs) {
    const cache = caches.get(v.user) ?? new Map<string, Entry>();
    caches.set(v.user, cache);
    const live = releaseAt(v.at);
    const release = fetch(cache, `html${v.route}`, live, HTML_KB, p.htmlH, v.at);
    let old = release < live;
    let skew = false;
    for (const a of routeAssets(v.route)) {
      const want = assetVersion(a, release);
      const used = p.hashed ? fetch(cache, `${a}@${want}`, want, ASSET_KB, p.assetH, v.at) : fetch(cache, `${a}`, assetVersion(a, live), ASSET_KB, p.assetH, v.at);
      if (used !== want) skew = true;
      if (used < assetVersion(a, live)) old = true;
    }
    if (old) outdated++;
    if (skew) mixed++;
  }
  return { views: vs.length, perView: Math.round((requests / vs.length) * 100) / 100, mb: Math.round(kb / 100) / 10, outdated, mixed };
}

export type SwrResult = EvaluateResult & { revalidateInBackground: boolean; body?: unknown };

export function evaluateSWR(request: CacheRequest, stored: StoredResponse | null, now: number): SwrResult {
  const base = evaluate(request, stored, now);
  if (!stored || base.outcome === "HIT" || base.outcome === "MISS" || base.maxAgeMs === null) {
    return { ...base, revalidateInBackground: false, body: base.outcome === "HIT" ? stored?.body : undefined };
  }
  const swr = /stale-while-revalidate=(\d+)/i.exec(header(stored.headers, "cache-control") ?? "");
  const windowMs = swr ? Number(swr[1]) * 1000 : 0;
  if (base.ageMs <= base.maxAgeMs + windowMs) {
    return { ...base, outcome: "STALE", revalidateInBackground: true, body: stored.body };
  }
  return { ...base, revalidateInBackground: false };
}

export function cacheKey(request: CacheRequest, response: { vary?: string }): string {
  const names = (response.vary ?? "")
    .split(",")
    .map((n) => n.trim().toLowerCase())
    .filter(Boolean)
    .sort();
  const parts = names.map((n) => `${n}=${header(request.headers, n) ?? ""}`);
  return [request.url, ...parts].join("|");
}
