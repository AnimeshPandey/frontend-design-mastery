/**
 * BundleGraph: model route-level code splitting, lazy edges, and preload overlap.
 */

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
