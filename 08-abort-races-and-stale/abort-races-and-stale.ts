/**
 * Latest-wins fetcher: newer queries abort older ones; stale responses are ignored.
 */
import type { Clock } from "../lib/clock.js";
import type { FakeNetwork } from "../lib/fake-network.js";

export type SearchView<T = unknown> = {
  query: string;
  data: T;
  generation: number;
};

export class LatestOnlyFetcher<T = unknown> {
  private generation = 0;
  private controller: AbortController | null = null;
  private view: SearchView<T> | null = null;
  private inFlightLocal = 0;

  constructor(private readonly net: FakeNetwork) {}

  /** Monotonic id of the current query; stale responses must not match this. */
  currentGeneration(): number {
    return this.generation;
  }

  getView(): SearchView<T> | null {
    return this.view;
  }

  inFlight(): number {
    return this.inFlightLocal;
  }

  /**
   * Start a search. Aborts any previous in-flight request.
   * Resolves when the latest request settles (or was aborted).
   */
  async search(query: string, latencyMs?: number): Promise<SearchView<T> | null> {
    this.controller?.abort();
    const ac = new AbortController();
    this.controller = ac;
    const gen = ++this.generation;
    this.inFlightLocal++;

    try {
      const data = (await this.net.fetch(`/search?q=${encodeURIComponent(query)}`, {
        signal: ac.signal,
        latencyMs,
        body: { query, hits: [`hit-for-${query}`] },
      })) as T;

      if (gen !== this.generation) {
        // Stale — a newer search won the race.
        return this.view;
      }
      this.view = { query, data, generation: gen };
      return this.view;
    } catch (err) {
      if (ac.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) {
        return this.view;
      }
      throw err;
    } finally {
      this.inFlightLocal = Math.max(0, this.inFlightLocal - 1);
      if (this.controller === ac) this.controller = null;
    }
  }

  /** Abort the current request and clear local in-flight bookkeeping. */
  abort(): void {
    this.controller?.abort();
    this.controller = null;
  }
}

export function createRaceSafeSearch<T = unknown>(net: FakeNetwork): LatestOnlyFetcher<T> {
  return new LatestOnlyFetcher<T>(net);
}

export class DedupedFetcher<T = unknown> {
  private inFlight = new Map<string, Promise<T>>();
  constructor(private readonly net: FakeNetwork) {}

  get(url: string): Promise<T> {
    const existing = this.inFlight.get(url);
    if (existing) return existing;
    const p = (this.net.fetch(url) as Promise<T>).finally(() => this.inFlight.delete(url));
    this.inFlight.set(url, p);
    return p;
  }
}

export async function fetchWithRetry(
  net: FakeNetwork,
  url: string,
  opts: { signal?: AbortSignal; retries: number; clock: Clock; backoffMs?: number },
): Promise<unknown> {
  const { signal, retries, clock, backoffMs = 0 } = opts;
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await net.fetch(url, { signal });
    } catch (err) {
      if (signal?.aborted || attempt >= retries) throw err;
      if (backoffMs > 0) await new Promise<void>((r) => clock.setTimeout(r, backoffMs * 2 ** attempt));
    }
  }
}
