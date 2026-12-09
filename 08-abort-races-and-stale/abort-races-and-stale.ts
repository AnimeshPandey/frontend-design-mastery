/**
 * Latest-wins fetcher: newer queries abort older ones; stale responses are ignored.
 */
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
