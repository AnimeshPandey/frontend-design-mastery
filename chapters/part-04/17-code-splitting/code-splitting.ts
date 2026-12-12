/**
 * BundleGraph: model route-level code splitting, lazy edges, and preload overlap.
 */

import type { Rng } from "../../../lib/rng.js";
export type ModuleNode = {
  id: string;
  bytes: number;
};

export type BundleGraphOptions = {
  entry: string;
  modules: Record<string, ModuleNode>;
  /** route id → module ids required (eager for entry route) */
  routes: Record<string, string[]>;
  /** modules that are lazy (not in initial download) */
  lazy: string[];
};

export type NavigateResult = {
  waitMs: number;
  downloadedBytes: number;
  fromCacheBytes: number;
};

export type BundleGraph = {
  initialBytes(): number;
  initialModuleIds(): string[];
  preload(moduleId: string, atMs: number): void;
  navigate(
    routeId: string,
    opts: { nowMs: number; networkBytesPerMs: number },
  ): NavigateResult;
};

export function createBundleGraph(opts: BundleGraphOptions): BundleGraph {
  const lazySet = new Set(opts.lazy);
  const preloaded = new Map<string, { atMs: number }>();
  const downloaded = new Set<string>();

  // Entry route modules that are not lazy are initially present.
  const entryMods = opts.routes[opts.entry] ?? [];
  for (const id of entryMods) {
    if (!lazySet.has(id)) downloaded.add(id);
  }

  const bytesOf = (id: string) => opts.modules[id]?.bytes ?? 0;

  return {
    initialBytes() {
      let sum = 0;
      for (const id of downloaded) sum += bytesOf(id);
      return sum;
    },
    initialModuleIds() {
      return [...downloaded].sort();
    },
    preload(moduleId: string, atMs: number) {
      if (!preloaded.has(moduleId)) preloaded.set(moduleId, { atMs });
    },
    navigate(routeId, { nowMs, networkBytesPerMs }) {
      const needed = opts.routes[routeId] ?? [];
      let waitMs = 0;
      let downloadedBytes = 0;
      let fromCacheBytes = 0;

      for (const id of needed) {
        const size = bytesOf(id);
        if (downloaded.has(id)) {
          fromCacheBytes += size;
          continue;
        }
        const prefetch = preloaded.get(id);
        if (prefetch) {
          const elapsed = Math.max(0, nowMs - prefetch.atMs);
          const prefetched = Math.min(size, elapsed * networkBytesPerMs);
          const remaining = size - prefetched;
          const partWait =
            networkBytesPerMs <= 0 ? 0 : Math.ceil(remaining / networkBytesPerMs);
          waitMs = Math.max(waitMs, partWait);
          downloadedBytes += remaining;
        } else {
          const partWait =
            networkBytesPerMs <= 0 ? 0 : Math.ceil(size / networkBytesPerMs);
          waitMs = Math.max(waitMs, partWait);
          downloadedBytes += size;
        }
        downloaded.add(id);
      }

      return { waitMs, downloadedBytes, fromCacheBytes };
    },
  };
}

export const ROUTE_KB = [60, 80, 120, 40, 100, 160, 50, 90, 70, 110];
export const KB_PER_MS = 0.2;
export const RTT_MS = 150;
const fetchMs = (r: number) => RTT_MS + ROUTE_KB[r]! / KB_PER_MS;

export type Visit = { route: number; dwellMs: number; leadMs: number; strayHover: number | null };

// Half of all navigations go to the next route in order, the pattern analytics would reveal.
export function sessions(rng: Rng, count: number, navs: number): Visit[][] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  return Array.from({ length: count }, () => {
    let at = 0;
    return Array.from({ length: navs }, () => {
      at = rng.next() < 0.5 ? (at + 1) % 10 : (at + 1 + Math.floor(rng.next() * 9)) % 10;
      const strayHover = rng.next() < 0.3 ? Math.floor(rng.next() * 10) : null;
      return { route: at, dwellMs: 2000 + exp(15_000), leadMs: 80 + exp(250), strayHover };
    });
  });
}

export const PREFETCHES = [
  { how: "no prefetch", kind: "none" },
  { how: "prefetch every route once the first page is idle", kind: "all" },
  { how: "prefetch a route on hover or touchstart", kind: "hover" },
  { how: "prefetch the most likely next route", kind: "likely" },
] as const;
export type Prefetch = (typeof PREFETCHES)[number];

export function prefetchRun(ss: Visit[][], p: Prefetch) {
  const waits: number[] = [];
  let wasteKb = 0;
  for (const s of ss) {
    const ready = new Map<number, number>([[0, 0]]);
    const used = new Set([0]);
    if (p.kind === "all") {
      let t = RTT_MS;
      for (let r = 1; r < 10; r++) ready.set(r, (t += ROUTE_KB[r]! / KB_PER_MS));
    }
    let now = 0;
    let cur = 0;
    for (const v of s) {
      const next = (cur + 1) % 10;
      if (p.kind === "likely" && !ready.has(next)) ready.set(next, now + fetchMs(next));
      now += v.dwellMs;
      if (p.kind === "hover") {
        for (const r of [v.strayHover, v.route]) if (r !== null && !ready.has(r)) ready.set(r, now - v.leadMs + fetchMs(r));
      }
      if (!ready.has(v.route)) ready.set(v.route, now + fetchMs(v.route));
      const wait = Math.max(0, ready.get(v.route)! - now);
      waits.push(wait);
      now += wait;
      used.add(v.route);
      cur = v.route;
    }
    for (const r of ready.keys()) if (!used.has(r)) wasteKb += ROUTE_KB[r]!;
  }
  waits.sort((a, b) => a - b);
  const mean = waits.reduce((a, b) => a + b, 0) / waits.length;
  return {
    meanMs: Math.round(mean),
    p95Ms: Math.round(waits[Math.min(waits.length - 1, Math.floor(waits.length * 0.95))]!),
    wasteKb: Math.round(wasteKb / ss.length),
  };
}

export function createBundleGraphWithShared(opts: BundleGraphOptions) {
  const graph = createBundleGraph(opts);
  const owner = new Map<string, string>();
  for (const id of graph.initialModuleIds()) owner.set(id, opts.entry);
  const usage = new Map<string, number>();
  for (const mods of Object.values(opts.routes)) for (const id of mods) usage.set(id, (usage.get(id) ?? 0) + 1);
  return {
    ...graph,
    navigate(routeId: string, nav: { nowMs: number; networkBytesPerMs: number }): NavigateResult {
      for (const id of opts.routes[routeId] ?? []) if (!owner.has(id)) owner.set(id, routeId);
      return graph.navigate(routeId, nav);
    },
    sharedModules(): string[] {
      return [...usage].filter(([, n]) => n > 1).map(([id]) => id).sort();
    },
    attributedTo(moduleId: string): string | undefined {
      return owner.get(moduleId);
    },
  };
}

export function createVisibleImport(opts: { moduleId: string; bytes: number }) {
  let startedAtMs: number | null = null;
  return {
    moduleId: opts.moduleId,
    bytes: opts.bytes,
    get started() {
      return startedAtMs !== null;
    },
    get startedAtMs() {
      return startedAtMs;
    },
    onVisible(atMs: number) {
      startedAtMs ??= atMs;
    },
  };
}
