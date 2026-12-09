/**
 * Host/remote module federation model — shared dep byte cost vs isolation.
 */

export type Package = { name: string; bytes: number; version: string };

export type RemoteStatus = "up" | "down";

export type FederationModel = {
  registerHost(deps: Package[]): void;
  registerRemote(name: string, deps: Package[], status?: RemoteStatus): void;
  /** Share matching name+version as singleton; else duplicate. */
  bundleBytes(mode: "shared" | "isolated"): {
    totalBytes: number;
    duplicated: string[];
    shared: string[];
  };
  /** Remote failure: does host stay up? */
  loadRemote(name: string): { hostUp: boolean; remoteLoaded: boolean; error?: string };
  setRemoteStatus(name: string, status: RemoteStatus): void;
};

export function createFederationModel(): FederationModel {
  let host: Package[] = [];
  const remotes = new Map<string, { deps: Package[]; status: RemoteStatus }>();

  return {
    registerHost(deps) {
      host = deps.map((d) => ({ ...d }));
    },
    registerRemote(name, deps, status = "up") {
      remotes.set(name, { deps: deps.map((d) => ({ ...d })), status });
    },
    setRemoteStatus(name, status) {
      const r = remotes.get(name);
      if (r) r.status = status;
    },
    bundleBytes(mode) {
      if (mode === "isolated") {
        let total = host.reduce((s, p) => s + p.bytes, 0);
        const duplicated: string[] = [];
        for (const r of remotes.values()) {
          for (const p of r.deps) {
            total += p.bytes;
            if (host.some((h) => h.name === p.name)) duplicated.push(p.name);
          }
        }
        return { totalBytes: total, duplicated, shared: [] };
      }
      // Shared singleton when name+version match.
      const map = new Map<string, Package>();
      const shared: string[] = [];
      const duplicated: string[] = [];
      for (const p of host) map.set(p.name, p);
      for (const r of remotes.values()) {
        for (const p of r.deps) {
          const existing = map.get(p.name);
          if (!existing) {
            map.set(p.name, p);
          } else if (existing.version === p.version) {
            if (!shared.includes(p.name)) shared.push(p.name);
          } else {
            duplicated.push(p.name);
            // pay for both versions
            map.set(`${p.name}@${p.version}`, p);
          }
        }
      }
      let total = 0;
      for (const p of map.values()) total += p.bytes;
      return { totalBytes: total, duplicated, shared };
    },
    loadRemote(name) {
      const r = remotes.get(name);
      if (!r) return { hostUp: true, remoteLoaded: false, error: "unknown-remote" };
      if (r.status === "down") {
        return { hostUp: true, remoteLoaded: false, error: "remote-unavailable" };
      }
      return { hostUp: true, remoteLoaded: true };
    },
  };
}
