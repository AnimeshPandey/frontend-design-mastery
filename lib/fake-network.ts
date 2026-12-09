import type { Clock } from "./clock.js";
import type { Rng } from "./rng.js";
import { mulberry32 } from "./rng.js";

export type FakeRequest = {
  id: string;
  url: string;
  startedAt: number;
  latencyMs: number;
  aborted: boolean;
};

export type FakeNetwork = {
  fetch(
    url: string,
    init?: { signal?: AbortSignal; latencyMs?: number; body?: unknown },
  ): Promise<unknown>;
  inFlight(): number;
  history(): ReadonlyArray<FakeRequest>;
  setLatency(ms: number): void;
  setFailureRate(p: number): void;
};

export function createFakeNetwork(opts: {
  clock: Clock;
  rng?: Rng;
  latencyMs?: number;
}): FakeNetwork {
  const rng = opts.rng ?? mulberry32(42);
  let latencyMs = opts.latencyMs ?? 100;
  let failureRate = 0;
  let seq = 0;
  const history: FakeRequest[] = [];
  let inFlight = 0;

  return {
    setLatency(ms) {
      latencyMs = ms;
    },
    setFailureRate(p) {
      failureRate = Math.min(1, Math.max(0, p));
    },
    inFlight: () => inFlight,
    history: () => history,
    fetch(url, init = {}) {
      const id = `req-${++seq}`;
      const wait = init.latencyMs ?? latencyMs;
      const startedAt = opts.clock.now();
      const record: FakeRequest = {
        id,
        url,
        startedAt,
        latencyMs: wait,
        aborted: false,
      };
      history.push(record);
      inFlight++;

      return new Promise((resolve, reject) => {
        const fail = () => {
          inFlight = Math.max(0, inFlight - 1);
          record.aborted = true;
          reject(new DOMException("Aborted", "AbortError"));
        };

        if (init.signal?.aborted) {
          fail();
          return;
        }

        const onAbort = () => {
          opts.clock.clearTimeout(timer);
          fail();
        };
        init.signal?.addEventListener("abort", onAbort, { once: true });

        const timer = opts.clock.setTimeout(() => {
          init.signal?.removeEventListener("abort", onAbort);
          inFlight = Math.max(0, inFlight - 1);
          if (rng.next() < failureRate) {
            reject(new Error(`network failure for ${url}`));
            return;
          }
          resolve(init.body ?? { url, ok: true });
        }, wait);
      });
    },
  };
}
