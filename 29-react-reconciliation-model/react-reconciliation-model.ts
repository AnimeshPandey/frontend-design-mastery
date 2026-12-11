/**
 * React reconciliation MODEL (no react package) — VDOM diff counters.
 */

export type VNode = {
  type: string;
  props: Record<string, unknown>;
  children: VNode[];
  key?: string;
};

export type DiffStats = {
  renders: number;
  childWork: number;
  bailouts: number;
  commits: number;
};

export type Reconciler = {
  render(tree: VNode): DiffStats;
  stats(): DiffStats;
  reset(): void;
};

function propsEqual(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  for (const k of ak) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function shallowSame(prev: VNode | null, next: VNode): boolean {
  if (!prev) return false;
  if (prev.type !== next.type) return false;
  if ((prev.key ?? null) !== (next.key ?? null)) return false;
  return propsEqual(prev.props, next.props);
}

export function h(
  type: string,
  props: Record<string, unknown> = {},
  children: VNode[] = [],
  key?: string,
): VNode {
  return { type, props, children, key };
}

export function createReconciler(): Reconciler {
  let prev: VNode | null = null;
  const stats: DiffStats = { renders: 0, childWork: 0, bailouts: 0, commits: 0 };

  const diff = (oldNode: VNode | null, next: VNode): void => {
    stats.renders++;
    if (shallowSame(oldNode, next)) {
      stats.bailouts++;
      // Same props → 0 child work (bail out of descending).
      return;
    }
    stats.commits++;
    const oldChildren = oldNode?.children ?? [];
    const n = Math.max(oldChildren.length, next.children.length);
    for (let i = 0; i < n; i++) {
      const oc = oldChildren[i] ?? null;
      const nc = next.children[i];
      if (!nc) continue;
      stats.childWork++;
      diff(oc, nc);
    }
  };

  return {
    render(tree) {
      const before = { ...stats };
      diff(prev, tree);
      prev = tree;
      return {
        renders: stats.renders - before.renders,
        childWork: stats.childWork - before.childWork,
        bailouts: stats.bailouts - before.bailouts,
        commits: stats.commits - before.commits,
      };
    },
    stats: () => ({ ...stats }),
    reset() {
      prev = null;
      stats.renders = 0;
      stats.childWork = 0;
      stats.bailouts = 0;
      stats.commits = 0;
    },
  };
}

export type KeyedStats = { creates: number; moves: number; deletes: number; updates: number };

export function createKeyedReconciler() {
  let prev: VNode | null = null;
  const keyOf = (n: VNode, i: number) => n.key ?? `#${i}`;
  const diff = (oldNode: VNode | null, next: VNode, s: KeyedStats) => {
    if (!oldNode || oldNode.type !== next.type) {
      s.creates++;
      for (const c of next.children) diff(null, c, s);
      return;
    }
    if (!propsEqual(oldNode.props, next.props)) s.updates++;
    const oldIndex = new Map(oldNode.children.map((c, i) => [keyOf(c, i), i]));
    const used = new Set<number>();
    next.children.forEach((child, i) => {
      const j = oldIndex.get(keyOf(child, i));
      if (j === undefined) {
        diff(null, child, s);
        return;
      }
      used.add(j);
      if (j !== i) s.moves++;
      diff(oldNode.children[j]!, child, s);
    });
    s.deletes += oldNode.children.length - used.size;
  };
  return {
    render(tree: VNode): KeyedStats {
      const s: KeyedStats = { creates: 0, moves: 0, deletes: 0, updates: 0 };
      diff(prev, tree, s);
      prev = tree;
      return s;
    },
  };
}

export function createMemoReconciler(compare: (a: Record<string, unknown>, b: Record<string, unknown>) => boolean) {
  let prev: VNode | null = null;
  const diff = (oldNode: VNode | null, next: VNode, s: DiffStats) => {
    s.renders++;
    if (oldNode && oldNode.type === next.type && (oldNode.key ?? null) === (next.key ?? null) && compare(oldNode.props, next.props)) {
      s.bailouts++;
      return;
    }
    s.commits++;
    next.children.forEach((c, i) => {
      s.childWork++;
      diff(oldNode?.children[i] ?? null, c, s);
    });
  };
  return {
    render(tree: VNode): DiffStats {
      const s: DiffStats = { renders: 0, childWork: 0, bailouts: 0, commits: 0 };
      diff(prev, tree, s);
      prev = tree;
      return s;
    },
  };
}
