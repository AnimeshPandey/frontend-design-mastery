/**
 * SpaNavigator model: mount/unmount pages and count retained listeners.
 */

import type { Rng } from "../../../lib/rng.js";
export type Listener = () => void;

export type PageHooks = {
  onMount(api: {
    addListener(target: string, event: string, fn: Listener): void;
  }): void;
  onUnmount?: () => void;
};

export type SpaNavigator = {
  readonly listenerCount: number;
  readonly retainedNodes: number;
  navigate(pageId: string, hooks: PageHooks): void;
  dispose(): void;
};

export function createSpaNavigator(): SpaNavigator {
  const listeners = new Map<string, Listener[]>();
  let retainedNodes = 0;
  let currentCleanup: (() => void) | undefined;
  let disposed = false;

  const key = (target: string, event: string) => `${target}:${event}`;

  return {
    get listenerCount() {
      let n = 0;
      for (const list of listeners.values()) n += list.length;
      return n;
    },
    get retainedNodes() {
      return retainedNodes;
    },
    navigate(pageId: string, hooks: PageHooks) {
      if (disposed) return;
      currentCleanup?.();
      currentCleanup = undefined;

      const cleanups: Array<() => void> = [];
      let nodes = 1; // the page root

      hooks.onMount({
        addListener(target, event, fn) {
          const k = key(target, event);
          const list = listeners.get(k) ?? [];
          list.push(fn);
          listeners.set(k, list);
          cleanups.push(() => {
            const cur = listeners.get(k) ?? [];
            const i = cur.indexOf(fn);
            if (i >= 0) cur.splice(i, 1);
            if (cur.length === 0) listeners.delete(k);
            else listeners.set(k, cur);
          });
        },
      });

      retainedNodes += nodes;

      currentCleanup = () => {
        if (hooks.onUnmount) {
          hooks.onUnmount();
          for (const c of cleanups) c();
        }
        // Without onUnmount, listeners + node stay retained (the leak).
        if (hooks.onUnmount) {
          retainedNodes = Math.max(0, retainedNodes - nodes);
        }
        // Always clear the current page pointer.
      };

      void pageId;
    },
    dispose() {
      disposed = true;
      currentCleanup?.();
      currentCleanup = undefined;
    },
  };
}

// Popular items are opened far more often than the rest (a Zipf distribution with exponent 0.9).
export function zipfKeys(rng: Rng, n: number, items: number): number[] {
  const cdf: number[] = [];
  let total = 0;
  for (let r = 1; r <= items; r++) cdf.push((total += r ** -0.9));
  return Array.from({ length: n }, () => {
    const x = rng.next() * total;
    let lo = 0;
    let hi = items - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (cdf[m]! < x) lo = m + 1;
      else hi = m;
    }
    return lo;
  });
}

export type CachePolicy = { maxEntries: number; maxKb: number; ttlS: number };

export const CACHE_POLICIES = [
  { how: "unbounded Map", maxEntries: Infinity, maxKb: Infinity, ttlS: Infinity },
  { how: "LRU, at most 200 entries", maxEntries: 200, maxKb: Infinity, ttlS: Infinity },
  { how: "LRU, at most 1,000 entries", maxEntries: 1_000, maxKb: Infinity, ttlS: Infinity },
  { how: "LRU, at most 20 MB", maxEntries: Infinity, maxKb: 20_000, ttlS: Infinity },
  { how: "drop entries unused for 10 minutes", maxEntries: Infinity, maxKb: Infinity, ttlS: 600 },
] as const;

// A Map keeps insertion order, so re-inserting on every hit leaves the least recently used entry first.
export function cacheRun(keys: number[], sizesKb: number[], gapS: number, c: CachePolicy) {
  const m = new Map<number, number>();
  let kb = 0;
  let peakKb = 0;
  let hits = 0;
  const drop = (k: number) => {
    m.delete(k);
    kb -= sizesKb[k]!;
  };
  keys.forEach((k, i) => {
    const now = i * gapS;
    for (const [old, at] of m) {
      if (now - at <= c.ttlS) break;
      drop(old);
    }
    if (m.has(k)) {
      hits++;
      m.delete(k);
    } else kb += sizesKb[k]!;
    m.set(k, now);
    while (m.size > c.maxEntries || kb > c.maxKb) drop(m.keys().next().value!);
    peakKb = Math.max(peakKb, kb);
  });
  return { hitPct: Math.round((hits / keys.length) * 100), endKb: kb, peakKb };
}

type HeapNode = { id: string; attached: boolean };

export function detectDetachedRetention(opts: { createNode: () => { id: string }; holdInClosure: boolean }) {
  const node: HeapNode = { ...opts.createNode(), attached: true };
  const document = new Set<HeapNode>([node]);
  const closures: HeapNode[][] = [];
  if (opts.holdInClosure) closures.push([node]);
  document.delete(node);
  node.attached = false;
  const reachable = new Set<HeapNode>([...document, ...closures.flat()]);
  const detached = [...reachable].filter((n) => !n.attached);
  return {
    detachedCount: detached.length,
    detachedIds: detached.map((n) => n.id),
    retainedByClosure: detached.some((n) => closures.some((c) => c.includes(n))),
  };
}

export class WeakRefCache<K, V extends object> {
  private entries = new Map<K, WeakRef<V>>();

  set(key: K, value: V): void {
    this.entries.set(key, new WeakRef(value));
  }

  get(key: K): V | undefined {
    const value = this.entries.get(key)?.deref();
    if (value === undefined) this.entries.delete(key);
    return value;
  }

  collect(): number {
    let dropped = 0;
    for (const [key, ref] of this.entries) {
      if (ref.deref() === undefined) {
        this.entries.delete(key);
        dropped++;
      }
    }
    return dropped;
  }

  get size(): number {
    return this.entries.size;
  }
}
