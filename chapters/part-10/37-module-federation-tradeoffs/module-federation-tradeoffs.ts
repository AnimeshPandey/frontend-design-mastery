/**
 * Host/remote module federation model — shared dep byte cost vs isolation.
 */

import type { Rng } from "../../../lib/rng.js";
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

export type Link = { rttMs: number; msPerKB: number };

export function links(rng: Rng, n: number): Link[] {
  return Array.from({ length: n }, () => ({ rttMs: 50 + -Math.log(1 - rng.next()) * 100, msPerKB: 2 + rng.next() * 10 }));
}

// The host carries React; the page shows two remotes of 60 KB and 80 KB, each with a 10 KB remote entry.
export const HOST_KB = 150;
export const REMOTE_KB = [60, 80];
export const ENTRY_KB = 10;
export const REACT_KB = 100;

export const COMPOSITIONS = [
  { how: "one build, route chunks", kind: "build" },
  { how: "federation, remotes found at runtime", kind: "chain" },
  { how: "federation, entries and modules preloaded from the HTML", kind: "preload" },
  { how: "found at runtime, one remote ships its own React", kind: "dupe" },
] as const;
export type Composition = (typeof COMPOSITIONS)[number];

export function composeLoad(l: Link, c: Composition) {
  const remotes = REMOTE_KB.reduce((a, b) => a + b, 0) + (c.kind === "dupe" ? REACT_KB : 0);
  const entries = c.kind === "build" ? 0 : ENTRY_KB * REMOTE_KB.length;
  const kb = HOST_KB + remotes + entries;
  const requests = 2 + REMOTE_KB.length * (c.kind === "build" ? 1 : 2);
  // A runtime chain waits for the host, then the entries, then the modules: two more round trips.
  const trips = c.kind === "build" || c.kind === "preload" ? 2 : 4;
  return { kb, requests, ms: trips * l.rttMs + kb * l.msPerKB };
}

export function composeRun(ls: Link[], c: Composition) {
  const ms = ls.map((l) => composeLoad(l, c).ms).sort((a, b) => a - b);
  const one = composeLoad(ls[0]!, c);
  return { kb: one.kb, requests: one.requests, p75: Math.round(ms[Math.floor(ms.length * 0.75)]!) };
}
