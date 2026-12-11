export type Signal<T> = { get(): T; set(value: T): void; peek(): T };
export type Computed<T> = { get(): T };
export type GraphStats = { recomputes: number; effectRuns: number };

export type Graph = {
  signal<T>(value: T): Signal<T>;
  computed<T>(fn: () => T): Computed<T>;
  effect(fn: () => void): () => void;
  stats(): GraphStats;
  resetStats(): void;
};

type Node = {
  id: number;
  kind: "signal" | "computed" | "effect";
  value: unknown;
  fn?: () => unknown;
  sources: Set<Node>;
  observers: Set<Node>;
  stale: boolean;
  disposed: boolean;
};

/** Push-dirty, pull-value: writes mark dependents stale; effects pull, each computed recomputes once. */
export type ExtendedGraph = Graph & {
  batch(fn: () => void): void;
  scope(fn: () => void): () => void;
  subscribers(s: Signal<unknown>): number;
};

export function createSignalGraph(): ExtendedGraph {
  let seq = 0;
  let depth = 0;
  let owner: (() => void)[] | null = null;
  const nodes = new WeakMap<object, Node>();
  let current: Node | null = null;
  const pending = new Set<Node>();
  const stats: GraphStats = { recomputes: 0, effectRuns: 0 };

  const node = (kind: Node["kind"], value: unknown, fn?: () => unknown): Node => ({
    id: seq++,
    kind,
    value,
    fn,
    sources: new Set(),
    observers: new Set(),
    stale: kind !== "signal",
    disposed: false,
  });

  const track = (source: Node) => {
    if (!current) return;
    current.sources.add(source);
    source.observers.add(current);
  };

  const unlink = (n: Node) => {
    for (const s of n.sources) s.observers.delete(n);
    n.sources.clear();
  };

  const run = (n: Node) => {
    unlink(n);
    const prev = current;
    current = n;
    try {
      n.value = n.fn!();
    } finally {
      current = prev;
    }
    n.stale = false;
  };

  const markStale = (n: Node) => {
    for (const o of n.observers) {
      if (o.kind === "effect") {
        if (!o.disposed) pending.add(o);
      } else if (!o.stale) {
        o.stale = true;
        markStale(o);
      }
    }
  };

  const flush = () => {
    while (pending.size > 0) {
      const next = [...pending].sort((a, b) => a.id - b.id)[0]!;
      pending.delete(next);
      stats.effectRuns++;
      run(next);
    }
  };

  return {
    signal<T>(value: T): Signal<T> {
      const n = node("signal", value);
      const sig: Signal<T> = {
        get: () => {
          track(n);
          return n.value as T;
        },
        peek: () => n.value as T,
        set: (v: T) => {
          if (Object.is(v, n.value)) return;
          n.value = v;
          markStale(n);
          if (depth === 0) flush();
        },
      };
      nodes.set(sig, n);
      return sig;
    },
    computed<T>(fn: () => T): Computed<T> {
      const n = node("computed", undefined, fn);
      return {
        get: () => {
          track(n);
          if (n.stale) {
            stats.recomputes++;
            run(n);
          }
          return n.value as T;
        },
      };
    },
    effect(fn: () => void) {
      const n = node("effect", undefined, fn);
      stats.effectRuns++;
      run(n);
      const dispose = () => {
        n.disposed = true;
        pending.delete(n);
        unlink(n);
      };
      owner?.push(dispose);
      return dispose;
    },
    batch(fn) {
      depth++;
      try {
        fn();
      } finally {
        if (--depth === 0) flush();
      }
    },
    scope(fn) {
      const prev = owner;
      const owned: (() => void)[] = [];
      owner = owned;
      try {
        fn();
      } finally {
        owner = prev;
      }
      return () => owned.forEach((d) => d());
    },
    subscribers: (s) => nodes.get(s)?.observers.size ?? 0,
    stats: () => ({ ...stats }),
    resetStats() {
      stats.recomputes = 0;
      stats.effectRuns = 0;
    },
  };
}

/** Eager push: a write recomputes each dependent immediately, depth first. */
export function createEagerGraph(): Graph {
  const stats: GraphStats = { recomputes: 0, effectRuns: 0 };
  type Dep = { recompute(): void };
  let current: Dep | null = null;

  const subscribe = (subs: Set<Dep>) => {
    if (current) subs.add(current);
  };

  return {
    signal<T>(value: T): Signal<T> {
      const subs = new Set<Dep>();
      let v = value;
      return {
        get: () => {
          subscribe(subs);
          return v;
        },
        peek: () => v,
        set: (next: T) => {
          if (Object.is(next, v)) return;
          v = next;
          for (const s of [...subs]) s.recompute();
        },
      };
    },
    computed<T>(fn: () => T): Computed<T> {
      const subs = new Set<Dep>();
      let v: T;
      const self: Dep = {
        recompute() {
          stats.recomputes++;
          const prev = current;
          current = self;
          v = fn();
          current = prev;
          for (const s of [...subs]) s.recompute();
        },
      };
      const prev = current;
      current = self;
      v = fn();
      current = prev;
      return {
        get: () => {
          subscribe(subs);
          return v;
        },
      };
    },
    effect(fn: () => void) {
      let live = true;
      const self: Dep = {
        recompute() {
          if (!live) return;
          stats.effectRuns++;
          const prev = current;
          current = self;
          fn();
          current = prev;
        },
      };
      self.recompute();
      return () => {
        live = false;
      };
    },
    stats: () => ({ ...stats }),
    resetStats() {
      stats.recomputes = 0;
      stats.effectRuns = 0;
    },
  };
}

/** Component tree stored as an implicit k-ary heap: children of i are k*i+1 … k*i+k. */
export type Tree = { size: number; branching: number };

export function childrenOf(tree: Tree, i: number): number[] {
  const out: number[] = [];
  for (let c = tree.branching * i + 1; c <= tree.branching * i + tree.branching && c < tree.size; c++) out.push(c);
  return out;
}

export function pathTo(tree: Tree, i: number): number[] {
  const path = [i];
  while (path[0]! > 0) path.unshift(Math.floor((path[0]! - 1) / tree.branching));
  return path;
}

/** State held at the root: every component renders again. */
export function topDownRender(tree: Tree): { renders: number } {
  let renders = 0;
  const visit = (i: number) => {
    renders++;
    for (const c of childrenOf(tree, i)) visit(c);
  };
  visit(0);
  return { renders };
}

/** Memoized components: only the path to the changed node renders; siblings pay a props comparison. */
export function memoRender(tree: Tree, changed: number): { renders: number; comparisons: number } {
  const path = pathTo(tree, changed);
  const comparisons = path.slice(0, -1).reduce((sum, i) => sum + childrenOf(tree, i).length, 0);
  return { renders: path.length, comparisons };
}

/** Digest loop: re-evaluate every watcher until a pass sees no change; listeners may write other values. */
export function digest(
  before: readonly number[],
  after: number[],
  opts: { cascade?: ReadonlyMap<number, number>; ttl?: number } = {},
): { evaluations: number; passes: number } {
  const ttl = opts.ttl ?? 10;
  const last = [...before];
  let evaluations = 0;
  for (let pass = 1; pass <= ttl; pass++) {
    let changed = false;
    for (let w = 0; w < after.length; w++) {
      evaluations++;
      if (Object.is(after[w], last[w])) continue;
      last[w] = after[w]!;
      changed = true;
      const target = opts.cascade?.get(w);
      if (target !== undefined) after[target] = after[target]! + 1;
    }
    if (!changed) return { evaluations, passes: pass };
  }
  throw new Error(`digest did not settle within ${ttl} passes`);
}

export const createBatchingGraph = createSignalGraph;
export const createScopedGraph = createSignalGraph;
