/**
 * Typeahead: debounce keystrokes, abort stale searches, cache hits skip the network.
 */
import type { Rng } from "../../../lib/rng.js";
import type { Clock } from "../../../lib/clock.js";
import { realClock } from "../../../lib/clock.js";
import { debounce } from "../../part-01/01-debounce-throttle/debounce-throttle.js";

export type SearchFn = (
  query: string,
  signal: AbortSignal,
) => Promise<string[]>;

export type TypeaheadOptions = {
  debounceMs: number;
  search: SearchFn;
  cache?: Map<string, string[]>;
  clock?: Clock;
  onResults?: (query: string, results: string[]) => void;
};

export type Typeahead = {
  input(query: string): void;
  dispose(): void;
  readonly pending: boolean;
  readonly lastQuery: string;
  readonly lastResults: ReadonlyArray<string>;
  readonly requestCount: number;
  readonly cacheHits: number;
};

export function createTypeahead(opts: TypeaheadOptions): Typeahead {
  const clock = opts.clock ?? realClock();
  const cache = opts.cache ?? new Map<string, string[]>();
  let controller: AbortController | undefined;
  let pending = false;
  let lastQuery = "";
  let lastResults: string[] = [];
  let requestCount = 0;
  let cacheHits = 0;
  let disposed = false;
  let generation = 0;

  const runSearch = async (query: string) => {
    if (disposed) return;
    const cached = cache.get(query);
    if (cached) {
      cacheHits++;
      controller?.abort();
      generation++;
      pending = false;
      lastQuery = query;
      lastResults = cached;
      opts.onResults?.(query, cached);
      return;
    }

    controller?.abort();
    controller = new AbortController();
    const gen = ++generation;
    pending = true;
    requestCount++;
    try {
      const results = await opts.search(query, controller.signal);
      if (disposed || gen !== generation) return;
      cache.set(query, results);
      lastQuery = query;
      lastResults = results;
      opts.onResults?.(query, results);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      throw err;
    } finally {
      if (gen === generation) pending = false;
    }
  };

  const debounced = debounce(
    (query: string) => {
      void runSearch(query);
    },
    opts.debounceMs,
    clock,
  );

  return {
    get pending() {
      return pending;
    },
    get lastQuery() {
      return lastQuery;
    },
    get lastResults() {
      return lastResults;
    },
    get requestCount() {
      return requestCount;
    },
    get cacheHits() {
      return cacheHits;
    },
    input(query: string) {
      if (disposed) return;
      debounced(query);
    },
    dispose() {
      disposed = true;
      debounced.cancel();
      controller?.abort();
      generation++;
      pending = false;
    },
  };
}

export const INDEX_KB = 40;
const resultKb = (count: number) => 0.3 + 0.1 * Math.min(10, count);

export function catalogue(rng: Rng, n: number, letters = "abcdefgh", len = 6): string[] {
  return Array.from({ length: n }, () =>
    Array.from({ length: len }, () => letters[Math.floor(rng.next() * letters.length)]).join(""),
  ).sort();
}

const lowerBound = (xs: string[], q: string) => {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (xs[m]! < q) lo = m + 1;
    else hi = m;
  }
  return lo;
};

export const prefixCount = (names: string[], q: string) => lowerBound(names, q + "￿") - lowerBound(names, q);

// Type a name from 2 letters until it is in the top 3; 15% of letters are a typo fixed with backspace.
export function typeName(rng: Rng, names: string[]): string[] {
  const target = names[Math.floor(rng.next() * names.length)]!;
  const qs: string[] = [];
  for (let i = 2; i <= target.length; i++) {
    if (rng.next() < 0.15) {
      qs.push(target.slice(0, i - 1) + "z");
      if (i > 2) qs.push(target.slice(0, i - 1));
    }
    const q = target.slice(0, i);
    qs.push(q);
    if (lowerBound(names, target) - lowerBound(names, q) < 3) break;
  }
  return qs;
}

export const CACHES = [
  { how: "no cache", kind: "none" },
  { how: "exact-match cache", kind: "exact" },
  { how: "exact match, plus filtering a complete shorter result", kind: "prefix" },
  { how: "download the 5,000-name index once, search locally", kind: "index" },
] as const;
export type Cache = (typeof CACHES)[number];

// A cached result with 10 or fewer matches is complete, so any longer query can filter it.
export function typeaheadCost(names: string[], users: string[][][], c: Cache) {
  let queries = 0;
  let requests = 0;
  let kb = 0;
  let local = 0;
  for (const user of users) {
    const seen = new Map<string, number>();
    for (const q of user.flat()) {
      queries++;
      const hit =
        c.kind === "index"
          ? seen.size > 0
          : c.kind !== "none" && (seen.has(q) || (c.kind === "prefix" && [...seen].some(([p, k]) => k <= 10 && q.startsWith(p))));
      if (hit) {
        local++;
        continue;
      }
      const n = prefixCount(names, q);
      requests++;
      kb += c.kind === "index" ? INDEX_KB : resultKb(n);
      seen.set(q, n);
    }
  }
  return { queries, requests, kb: Math.round(kb * 10) / 10, localPct: Math.round((local / queries) * 100) };
}

class LruMap<K, V> extends Map<K, V> {
  constructor(private readonly maxSize: number) {
    super();
  }

  override get(key: K): V | undefined {
    if (!super.has(key)) return undefined;
    const value = super.get(key)!;
    super.delete(key);
    super.set(key, value);
    return value;
  }

  override set(key: K, value: V): this {
    super.delete(key);
    super.set(key, value);
    while (this.size > this.maxSize) this.delete(this.keys().next().value as K);
    return this;
  }
}

export function createTypeaheadLru(opts: Omit<TypeaheadOptions, "cache"> & { maxSize: number }): Typeahead {
  return createTypeahead({ ...opts, cache: new LruMap<string, string[]>(opts.maxSize) });
}

export function highlightRanges(text: string, query: string): { start: number; end: number }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hay = text.toLowerCase();
  const ranges: { start: number; end: number }[] = [];
  for (let i = hay.indexOf(q); i !== -1; i = hay.indexOf(q, i + q.length)) {
    ranges.push({ start: i, end: i + q.length });
  }
  return ranges;
}
