/**
 * Latest-wins fetcher: newer queries abort older ones; stale responses are ignored.
 */
import type { Rng } from "../../../lib/rng.js";
import type { Clock } from "../../../lib/clock.js";
import type { FakeNetwork } from "../../../lib/fake-network.js";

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

export type Typing = { keys: number[]; latency: number[] };

// Search sessions of 5-15 keys; 5% of responses take an extra 800 ms.
export function typingSessions(rng: Rng, n: number): Typing[] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  return Array.from({ length: n }, () => {
    const count = 5 + Math.floor(rng.next() * 11);
    const keys: number[] = [];
    const latency: number[] = [];
    for (let i = 0, t = 0; i < count; i++, t += 40 + exp(110)) {
      keys.push(Math.round(t));
      latency.push(Math.round(60 + exp(120) + (rng.next() < 0.05 ? 800 : 0)));
    }
    return { keys, latency };
  });
}

export const SEARCHES = [
  { how: "apply every response", guard: false, abort: false, debounceMs: 0 },
  { how: "latest wins: ignore older responses", guard: true, abort: false, debounceMs: 0 },
  { how: "latest wins and abort the previous request", guard: true, abort: true, debounceMs: 0 },
  { how: "debounce 150 ms, latest wins, abort", guard: true, abort: true, debounceMs: 150 },
] as const;
export type Search = (typeof SEARCHES)[number];

export const TO_SERVER_MS = 40;

// An abort only saves server work if it lands before the request reaches the server.
export function searchRun(ts: Typing[], s: Search) {
  let stale = 0;
  let wrongEnd = 0;
  let serverRuns = 0;
  let downloads = 0;
  for (const t of ts) {
    const sent = t.keys
      .map((at, i) => ({ i, at: at + s.debounceMs, gap: (t.keys[i + 1] ?? Infinity) - at }))
      .filter((x) => x.gap >= s.debounceMs)
      .map((x) => ({ at: x.at, arrive: x.at + t.latency[x.i]! }));
    const done: number[] = [];
    sent.forEach((x, k) => {
      const abortAt = s.abort ? (sent[k + 1]?.at ?? Infinity) : Infinity;
      if (x.at + TO_SERVER_MS < abortAt) serverRuns++;
      if (x.arrive < abortAt) {
        downloads++;
        done.push(k);
      }
    });
    let shown = -1;
    for (const k of done.sort((a, b) => sent[a]!.arrive - sent[b]!.arrive)) {
      const latest = sent.filter((x) => x.at <= sent[k]!.arrive).length - 1;
      if (s.guard && k !== latest) continue;
      if (k < latest) stale++;
      shown = k;
    }
    if (shown !== sent.length - 1) wrongEnd++;
  }
  return { stale, wrongEnd, serverRuns, downloads };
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
