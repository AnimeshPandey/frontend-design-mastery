import { debounce } from "../../chapters/part-01/01-debounce-throttle/debounce-throttle.js";
import { createTypeahead } from "../../chapters/part-03/13-typeahead/typeahead.js";
import type { Clock } from "../../lib/clock.js";
import { realClock } from "../../lib/clock.js";

export type SearchFn = (
  query: string,
  signal: AbortSignal | undefined,
) => Promise<string[]>;

export type TypeaheadAppOptions = {
  debounceMs: number;
  search: SearchFn;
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
  let typed = "";
  let painted = "";
  let results: string[] = [];
  let stalePaints = 0;
  let naiveRequests = 0;
  let disposed = false;

  const paint = (query: string, r: string[]) => {
    if (disposed) return;
    if (query !== typed) stalePaints++;
    painted = query;
    results = r;
    opts.onPaint?.(query, r);
  };

  const safe =
    opts.abortEnabled === false
      ? undefined
      : createTypeahead({ debounceMs: opts.debounceMs, search: opts.search, clock, onResults: paint });

  const naive = safe
    ? undefined
    : debounce(
        (q: string) => {
          naiveRequests++;
          void opts.search(q, undefined).then((r) => paint(q, r));
        },
        opts.debounceMs,
        clock,
      );

  return {
    get requestCount() {
      return safe ? safe.requestCount : naiveRequests;
    },
    get cacheHits() {
      return safe?.cacheHits ?? 0;
    },
    get stalePaints() {
      return stalePaints;
    },
    get lastQuery() {
      return painted || typed;
    },
    get lastResults() {
      return results;
    },
    input(query) {
      if (disposed) return;
      typed = query;
      if (safe) safe.input(query);
      else naive?.(query);
    },
    dispose() {
      disposed = true;
      safe?.dispose();
      naive?.cancel();
    },
  };
}
