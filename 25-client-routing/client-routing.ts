/**
 * Client-side router model: history stack, match, params, scroll restoration, blockers.
 */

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
