/**
 * Design 01 — Typeahead composition of ch 01 (debounce), 08 (abort/latest-wins), 13.
 */
import { debounce } from "../../01-debounce-throttle/debounce-throttle.js";
import type { Clock } from "../../lib/clock.js";
import { realClock } from "../../lib/clock.js";

export type SearchFn = (
  query: string,
  signal: AbortSignal | undefined,
) => Promise<string[]>;

export type TypeaheadAppOptions = {
  debounceMs: number;
  search: SearchFn;
  /** When false, overlapping responses can overwrite (stale paints). */
  abortEnabled?: boolean;
  clock?: Clock;
  onPaint?: (query: string, results: string[]) => void;
};

export type TypeaheadApp = {
  input(query: string): void;
  dispose(): void;
  readonly requestCount: number;
  readonly cacheHits: number;
  readonly stalePaints: number;
  readonly lastQuery: string;
  readonly lastResults: ReadonlyArray<string>;
};

export function createTypeaheadApp(opts: TypeaheadAppOptions): TypeaheadApp {
  const clock = opts.clock ?? realClock();
  const abortEnabled = opts.abortEnabled !== false;
  const cache = new Map<string, string[]>();
  let controller: AbortController | undefined;
  let generation = 0;
  let requestCount = 0;
  let cacheHits = 0;
  let stalePaints = 0;
  let lastQuery = "";
  let lastResults: string[] = [];
  let disposed = false;

  const paint = (query: string, results: string[], gen: number) => {
    if (disposed) return;
    if (abortEnabled && gen !== generation) {
      stalePaints++;
      return;
    }
    if (!abortEnabled && query !== lastQuery && lastQuery !== "" && gen < generation) {
      // late response for an older query while a newer query is current
      stalePaints++;
    }
    lastQuery = query;
    lastResults = results;
    opts.onPaint?.(query, results);
  };

  const runSearch = async (query: string) => {
    if (disposed) return;
    const cached = cache.get(query);
    if (cached) {
      cacheHits++;
      const gen = generation;
      paint(query, cached, gen);
      return;
    }

    if (abortEnabled) controller?.abort();
    controller = new AbortController();
    const gen = ++generation;
    lastQuery = query;
    requestCount++;
    try {
      const results = await opts.search(
        query,
        abortEnabled ? controller.signal : undefined,
      );
      if (disposed) return;
      if (abortEnabled && gen !== generation) return;
      if (!abortEnabled && gen !== generation) {
        // apply anyway — demonstrates stale overwrite
        stalePaints++;
      }
      cache.set(query, results);
      lastQuery = query;
      lastResults = results;
      opts.onPaint?.(query, results);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      throw err;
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
    get requestCount() {
      return requestCount;
    },
    get cacheHits() {
      return cacheHits;
    },
    get stalePaints() {
      return stalePaints;
    },
    get lastQuery() {
      return lastQuery;
    },
    get lastResults() {
      return lastResults;
    },
    input(query: string) {
      if (disposed) return;
      lastQuery = query;
      debounced(query);
    },
    dispose() {
      disposed = true;
      debounced.cancel();
      controller?.abort();
      generation++;
    },
  };
}
