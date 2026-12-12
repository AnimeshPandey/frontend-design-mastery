/**
 * Sequential vs parallel vs DAG fetch timing with an injectable network.
 */
import { realClock } from "../../../lib/clock.js";
import type { FakeNetwork } from "../../../lib/fake-network.js";

export type FetchFn = (url: string) => Promise<unknown>;

export async function fetchSequential(
  urls: string[],
  fetchImpl: FetchFn,
): Promise<{ results: unknown[]; elapsedMs: number; startedAt: number; endedAt: number }> {
  const startedAt = performanceNow();
  const results: unknown[] = [];
  for (const url of urls) {
    results.push(await fetchImpl(url));
  }
  const endedAt = performanceNow();
  return { results, startedAt, endedAt, elapsedMs: endedAt - startedAt };
}

export async function fetchParallel(
  urls: string[],
  fetchImpl: FetchFn,
): Promise<{ results: unknown[]; elapsedMs: number }> {
  const startedAt = performanceNow();
  const results = await Promise.all(urls.map((u) => fetchImpl(u)));
  const endedAt = performanceNow();
  return { results, elapsedMs: endedAt - startedAt };
}

/** nodes: id -> { url, deps: id[] }. Returns elapsed along the critical path. */
export async function fetchDag(
  nodes: Record<string, { url: string; deps: string[] }>,
  fetchImpl: FetchFn,
): Promise<{ results: Record<string, unknown>; elapsedMs: number }> {
  const startedAt = performanceNow();
  const results: Record<string, unknown> = {};
  const inflight = new Map<string, Promise<unknown>>();

  const run = (id: string): Promise<unknown> => {
    const existing = inflight.get(id);
    if (existing) return existing;
    const node = nodes[id];
    if (!node) throw new Error(`unknown node ${id}`);
    const p = (async () => {
      await Promise.all(node.deps.map(run));
      const value = await fetchImpl(node.url);
      results[id] = value;
      return value;
    })();
    inflight.set(id, p);
    return p;
  };

  await Promise.all(Object.keys(nodes).map(run));
  const endedAt = performanceNow();
  return { results, elapsedMs: endedAt - startedAt };
}

export function networkFetch(net: FakeNetwork): FetchFn {
  return (url) => net.fetch(url);
}

/** Fake-clock aware "now" injected by demos via global override — default Date. */
let nowFn = realClock().now;
export function setNow(fn: () => number): void {
  nowFn = fn;
}
function performanceNow(): number {
  return nowFn();
}

export const SERVER_MS = 30;
export const DATACENTER_RTT_MS = 2;

export const PLANS = [
  { how: "fetch in component effects after the code loads", levels: 4, afterCode: true, bff: false },
  { how: "route loader started with navigation", levels: 4, afterCode: false, bff: false },
  { how: "route loader with only the real dependencies (org id from the URL)", levels: 2, afterCode: false, bff: false },
  { how: "one BFF call that runs the chain inside the data center", levels: 4, afterCode: false, bff: true },
] as const;
export type Plan = (typeof PLANS)[number];

// The route's code needs two round trips plus 100 ms; data needs one round trip plus server time per level.
export function pageReady(p: Plan, rttMs: number) {
  const code = 2 * rttMs + 100;
  const data = p.bff ? rttMs + p.levels * (DATACENTER_RTT_MS + SERVER_MS) : p.levels * (rttMs + SERVER_MS);
  return { readyMs: p.afterCode ? code + data : Math.max(code, data), roundTrips: p.bff ? 1 : p.levels };
}

export async function fetchPool(urls: string[], fetchImpl: FetchFn, limit: number): Promise<{ results: unknown[] }> {
  if (limit < 1) throw new Error(`limit must be >= 1, got ${limit}`);
  const results: unknown[] = new Array(urls.length);
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      results[i] = await fetchImpl(urls[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, urls.length) }, worker));
  return { results };
}

export async function fetchSettled(
  urls: string[],
  fetchImpl: FetchFn,
): Promise<{ results: PromiseSettledResult<unknown>[] }> {
  return { results: await Promise.allSettled(urls.map((u) => fetchImpl(u))) };
}
