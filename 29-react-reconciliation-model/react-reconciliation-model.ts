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
