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

type Semver = [number, number, number];
const parseSemver = (v: string): Semver => {
  const [a = 0, b = 0, c = 0] = v.replace(/^[~^=v]/, "").split(".").map(Number);
  return [a, b, c];
};
const cmp = (a: Semver, b: Semver) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

export function satisfies(version: string, range: string): boolean {
  const v = parseSemver(version);
  const r = parseSemver(range);
  if (range.startsWith("^")) return v[0] === r[0] && (r[0] > 0 || v[1] === r[1]) && cmp(v, r) >= 0;
  if (range.startsWith("~")) return v[0] === r[0] && v[1] === r[1] && cmp(v, r) >= 0;
  return cmp(v, r) === 0;
}

export type RangedPackage = Package & { range?: string };

export function createRangedFederation() {
  const host = new Map<string, RangedPackage>();
  const remotes = new Map<string, Package[]>();
  return {
    registerHost(pkgs: RangedPackage[]) {
      for (const p of pkgs) host.set(p.name, p);
    },
    registerRemote(name: string, pkgs: Package[]) {
      remotes.set(name, pkgs);
    },
    bundleBytes(_mode: "shared") {
      const duplicated: string[] = [];
      let bytes = [...host.values()].reduce((s, p) => s + p.bytes, 0);
      for (const [remote, pkgs] of remotes) {
        for (const p of pkgs) {
          const h = host.get(p.name);
          if (h && satisfies(p.version, h.range ?? h.version)) continue;
          duplicated.push(`${remote}:${p.name}@${p.version}`);
          bytes += p.bytes;
        }
      }
      return { bytes, duplicated };
    },
  };
}

export function createContractGate(opts: { hostContract: number; supportsPrevious?: boolean }) {
  return {
    acceptRemote(remote: { contract: number }) {
      const ok =
        remote.contract === opts.hostContract || (opts.supportsPrevious === true && remote.contract === opts.hostContract - 1);
      return { ok, reason: ok ? "compatible" : `contract ${remote.contract} not supported by host ${opts.hostContract}` };
    },
  };
}
