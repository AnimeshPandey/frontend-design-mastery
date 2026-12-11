/**
 * Browser-ish HTTP cache policy: freshness via max-age, validation via ETag.
 */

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
