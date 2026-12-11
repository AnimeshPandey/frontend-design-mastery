/**
 * Typeahead: debounce keystrokes, abort stale searches, cache hits skip the network.
 */
import type { Clock } from "../lib/clock.js";
import { realClock } from "../lib/clock.js";
import { debounce } from "../01-debounce-throttle/debounce-throttle.js";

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
