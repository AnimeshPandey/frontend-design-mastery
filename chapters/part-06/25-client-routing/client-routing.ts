/**
 * Client-side router model: history stack, match, params, scroll restoration, blockers.
 */

import type { Rng } from "../../../lib/rng.js";
export type RouteDef = {
  path: string; // e.g. "/users/:id"
  name: string;
};

export type Match = {
  name: string;
  path: string;
  params: Record<string, string>;
  pathname: string;
};

export type HistoryEntry = {
  pathname: string;
  scrollY: number;
  key: string;
};

export type NavigateResult =
  | { ok: true; match: Match; blocked: false }
  | { ok: false; blocked: true; reason: string }
  | { ok: false; blocked: false; reason: "not-found" };

export type RouterModel = {
  navigate(pathname: string, opts?: { scrollY?: number; replace?: boolean }): NavigateResult;
  back(): NavigateResult | { ok: false; reason: "no-history" };
  forward(): NavigateResult | { ok: false; reason: "no-history" };
  match(pathname: string): Match | null;
  getScrollY(): number;
  setScrollY(y: number): void;
  setDirty(dirty: boolean): void;
  isDirty(): boolean;
  historyLength(): number;
  index(): number;
  location(): string;
  entries(): ReadonlyArray<HistoryEntry>;
};

function compile(path: string): { keys: string[]; re: RegExp } {
  const keys: string[] = [];
  const parts = path.split("/").map((seg) => {
    if (seg.startsWith(":")) {
      keys.push(seg.slice(1));
      return "([^/]+)";
    }
    return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  return { keys, re: new RegExp(`^${parts.join("/")}$`) };
}

export function createRouter(routes: RouteDef[], initialPath = "/"): RouterModel {
  const compiled = routes.map((r) => ({ ...r, ...compile(r.path) }));
  let dirty = false;
  let keySeq = 0;
  const stack: HistoryEntry[] = [
    { pathname: initialPath, scrollY: 0, key: `k${++keySeq}` },
  ];
  let idx = 0;

  const match = (pathname: string): Match | null => {
    for (const r of compiled) {
      const m = pathname.match(r.re);
      if (!m) continue;
      const params: Record<string, string> = {};
      r.keys.forEach((k, i) => {
        params[k] = decodeURIComponent(m[i + 1] ?? "");
      });
      return { name: r.name, path: r.path, params, pathname };
    }
    return null;
  };

  const apply = (pathname: string): NavigateResult => {
    const m = match(pathname);
    if (!m) return { ok: false, blocked: false, reason: "not-found" };
    return { ok: true, match: m, blocked: false };
  };

  return {
    match,
    navigate(pathname, opts = {}) {
      if (dirty && !opts.replace) {
        return { ok: false, blocked: true, reason: "dirty-form" };
      }
      const result = apply(pathname);
      if (!result.ok) return result;
      // Current entry scrollY is whatever setScrollY last wrote; opts.scrollY is for the new entry.
      const entry: HistoryEntry = {
        pathname,
        scrollY: opts.scrollY ?? 0,
        key: `k${++keySeq}`,
      };
      if (opts.replace) {
        stack[idx] = entry;
      } else {
        stack.splice(idx + 1);
        stack.push(entry);
        idx = stack.length - 1;
      }
      return result;
    },
    back() {
      if (idx <= 0) return { ok: false, reason: "no-history" };
      if (dirty) return { ok: false, blocked: true, reason: "dirty-form" };
      idx -= 1;
      return apply(stack[idx]!.pathname);
    },
    forward() {
      if (idx >= stack.length - 1) return { ok: false, reason: "no-history" };
      if (dirty) return { ok: false, blocked: true, reason: "dirty-form" };
      idx += 1;
      return apply(stack[idx]!.pathname);
    },
    getScrollY: () => stack[idx]!.scrollY,
    setScrollY(y) {
      stack[idx]!.scrollY = y;
    },
    setDirty(d) {
      dirty = d;
    },
    isDirty: () => dirty,
    historyLength: () => stack.length,
    index: () => idx,
    location: () => stack[idx]!.pathname,
    entries: () => stack,
  };
}

export const ROUTE_COUNT = 12;
export const RELEASES_H = [10, 16, 34, 40, 58, 64, 82, 88, 106, 112];
export type Tab = { openH: number; navsH: number[]; routes: number[] };

// Tabs opened in working hours; 30% stay open for days, and the user navigates about every 20 minutes.
export function openTabs(rng: Rng, n: number, days = 7): Tab[] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  return Array.from({ length: n }, () => {
    const openH = Math.floor(rng.next() * days) * 24 + 8 + rng.next() * 10;
    const end = Math.min(openH + (rng.next() < 0.3 ? exp(72) : exp(1)), days * 24);
    const navsH: number[] = [];
    const routes: number[] = [];
    for (let h = openH + exp(1 / 3); h < end; h += exp(1 / 3)) {
      navsH.push(h);
      routes.push(Math.floor(rng.next() ** 2 * ROUTE_COUNT));
    }
    return { openH, navsH, routes };
  });
}

export const SKEW_POLICIES = [
  { how: "delete old chunks on release", kind: "delete" },
  { how: "delete old chunks, reload when a chunk fails", kind: "reload" },
  { how: "keep old chunks", kind: "keep" },
  { how: "keep old chunks, full load on the first navigation after a release", kind: "check" },
] as const;
export type SkewPolicy = (typeof SKEW_POLICIES)[number];

const releaseAt = (h: number) => RELEASES_H.filter((r) => r <= h).length;

export function skewRun(tabs: Tab[], p: SkewPolicy) {
  let failed = 0;
  let reloads = 0;
  let stale = 0;
  let longestH = 0;
  let navs = 0;
  for (const t of tabs) {
    let v = releaseAt(t.openH);
    let loaded = new Set<number>();
    t.navsH.forEach((h, i) => {
      navs++;
      const live = releaseAt(h);
      const r = t.routes[i]!;
      const reload = () => {
        reloads++;
        v = live;
        loaded = new Set();
      };
      if (p.kind === "check" && v < live) reload();
      if (!loaded.has(r) && v < live && p.kind !== "keep") {
        // A lazy route chunk from a deleted release fails; the user refreshes, or the app does it for them.
        if (p.kind === "delete") failed++;
        reload();
      }
      loaded.add(r);
      if (v < live) {
        stale++;
        longestH = Math.max(longestH, h - RELEASES_H[v]!);
      }
    });
  }
  return { navs, failed, reloads, stale, longestH: Math.round(longestH) };
}

export type NestedRouteDef = { path: string; name?: string; layout?: string; children?: NestedRouteDef[] };

const joinPath = (a: string, b: string) => `/${[...a.split("/"), ...b.split("/")].filter(Boolean).join("/")}`;

export function createNestedRouter(defs: NestedRouteDef[]) {
  const flat: { name: string; layouts: string[]; keys: string[]; re: RegExp }[] = [];
  const walk = (list: NestedRouteDef[], base: string, layouts: string[]) => {
    for (const d of list) {
      const path = joinPath(base, d.path);
      const chain = d.layout ? [...layouts, d.layout] : layouts;
      if (d.name) flat.push({ name: d.name, layouts: chain, ...compile(path) });
      if (d.children) walk(d.children, path, chain);
    }
  };
  walk(defs, "/", []);
  return {
    match(pathname: string) {
      for (const r of flat) {
        const m = r.re.exec(pathname);
        if (m) return { name: r.name, layouts: r.layouts, params: Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]!])) };
      }
      return { name: null, layouts: [] as string[], params: {} as Record<string, string> };
    },
  };
}

function matchSlot(route: RouteDef, pathname: string): Match | null {
  const want = route.path.split("/").filter(Boolean);
  const have = pathname.split("/").filter(Boolean);
  if (have.length > want.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const seg = want[i]!;
    if (i >= have.length) {
      if (seg.startsWith(":")) return null;
      continue;
    }
    if (seg.startsWith(":")) params[seg.slice(1)] = have[i]!;
    else if (seg !== have[i]) return null;
  }
  return { name: route.name, path: route.path, params, pathname };
}

export function createParallelRouter(slots: Record<string, RouteDef[]>) {
  const active = new Map<string, Match | null>();
  return {
    navigate(pathname: string, opts: { slots?: string[] } = {}) {
      for (const slot of opts.slots ?? Object.keys(slots)) {
        const routes = slots[slot] ?? [];
        const exact = routes.find((r) => compile(r.path).re.test(pathname));
        const route = exact ?? routes.find((r) => matchSlot(r, pathname));
        active.set(slot, route ? matchSlot(route, pathname) : null);
      }
    },
    slot(name: string): Match | null {
      return active.get(name) ?? null;
    },
  };
}
