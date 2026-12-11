/**
 * Service worker lifecycle + cache-first hit ratio model.
 */

export type CacheStrategy = "cache-first" | "network-first" | "stale-while-revalidate";

export type SwState = "installing" | "waiting" | "activating" | "activated" | "redundant";

export type NavigateResult = {
  from: "cache" | "network";
  status: number;
};

export type ServiceWorkerModel = {
  install(version: string, precacheUrls: string[]): void;
  /** Activate waiting worker; if skipWaiting, take control immediately. */
  activate(opts?: { skipWaiting?: boolean }): void;
  navigate(url: string, strategy?: CacheStrategy): NavigateResult;
  put(url: string, body: string): void;
  hitRatio(): number;
  hits(): number;
  misses(): number;
  state(): SwState;
  controllingClients(): number;
  waitingVersion(): string | null;
  activeVersion(): string | null;
};

export function createServiceWorkerModel(opts?: {
  initialClients?: number;
}): ServiceWorkerModel {
  let state: SwState = "redundant";
  let activeVersion: string | null = null;
  let waitingVersion: string | null = null;
  let installingVersion: string | null = null;
  const cache = new Map<string, string>();
  const waitingCache = new Map<string, string>();
  let hits = 0;
  let misses = 0;
  let clients = opts?.initialClients ?? 1;
  let uncontrolled = 0;

  return {
    install(version, precacheUrls) {
      installingVersion = version;
      state = "installing";
      waitingCache.clear();
      for (const u of precacheUrls) waitingCache.set(u, `v:${version}:${u}`);
      waitingVersion = version;
      installingVersion = null;
      state = "waiting";
    },
    activate(optsAct = {}) {
      if (!waitingVersion) return;
      if (optsAct.skipWaiting) {
        // Old clients become uncontrolled until claim.
        uncontrolled = clients;
        clients = 0;
      }
      cache.clear();
      for (const [k, v] of waitingCache) cache.set(k, v);
      waitingCache.clear();
      activeVersion = waitingVersion;
      waitingVersion = null;
      state = "activated";
      if (optsAct.skipWaiting) {
        clients = uncontrolled;
        uncontrolled = 0;
      } else {
        // Without skipWaiting, wait for reload — model: still controlled by old until claim.
        // For simplicity after activate without skipWaiting we still switch cache but mark waiting cleared.
      }
    },
    navigate(url, strategy = "cache-first") {
      if (strategy === "cache-first") {
        if (cache.has(url)) {
          hits++;
          return { from: "cache", status: 200 };
        }
        misses++;
        cache.set(url, `net:${url}`);
        return { from: "network", status: 200 };
      }
      if (strategy === "network-first") {
        misses++;
        cache.set(url, `net:${url}`);
        return { from: "network", status: 200 };
      }
      // SWR: return cache if present, else network.
      if (cache.has(url)) {
        hits++;
        return { from: "cache", status: 200 };
      }
      misses++;
      cache.set(url, `net:${url}`);
      return { from: "network", status: 200 };
    },
    put(url, body) {
      cache.set(url, body);
    },
    hitRatio() {
      const t = hits + misses;
      return t === 0 ? 0 : hits / t;
    },
    hits: () => hits,
    misses: () => misses,
    state: () => state,
    controllingClients: () => clients,
    waitingVersion: () => waitingVersion,
    activeVersion: () => activeVersion,
  };
}

/** Clients still on old SW after skipWaiting before claim — exposed for demos. */
export function skipWaitingUncontrolledCount(
  clientsBefore: number,
  claimed: boolean,
): number {
  return claimed ? 0 : clientsBefore;
}

export function createSwrCache() {
  const cache = new Map<string, string>();
  const revalidations: string[] = [];
  return {
    put(url: string, body: string) {
      cache.set(url, body);
    },
    navigate(url: string): { from: "cache" | "network"; body: string | undefined; revalidating: boolean } {
      const body = cache.get(url);
      if (body === undefined) return { from: "network", body: undefined, revalidating: false };
      revalidations.push(url);
      return { from: "cache", body, revalidating: true };
    },
    revalidate(url: string, body: string) {
      cache.set(url, body);
    },
    pendingRevalidations: (): readonly string[] => revalidations,
  };
}

export function createSmartSw(opts?: { initialClients?: number }) {
  const sw = createServiceWorkerModel(opts);
  return {
    ...sw,
    navigate(url: string, strategy?: CacheStrategy): NavigateResult {
      const path = new URL(url, "https://app.invalid").pathname;
      return sw.navigate(url, path.startsWith("/api/") ? "network-first" : (strategy ?? "cache-first"));
    },
  };
}
