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

export type Comp = { name: string; costMs: number; memo?: boolean; propsChange?: boolean; trigger?: boolean; selector?: boolean; children?: Comp[] };
export const COMPARE_MS = 0.002;

// A component renders when its own state, context or selection changed, or its parent rendered and memo did not stop it.
export function renderPass(n: Comp, parentRendered = false, acc = { renders: 0, compares: 0, ms: 0 }) {
  if (n.selector) acc.compares++;
  let rendered = !!n.trigger;
  if (!rendered && parentRendered) {
    if (n.memo) acc.compares++;
    rendered = !n.memo || !!n.propsChange;
  }
  if (rendered) {
    acc.renders++;
    acc.ms += n.costMs;
  }
  for (const c of n.children ?? []) renderPass(c, rendered, acc);
  return acc;
}

export const STATE_HOMES = [
  { how: "form values in App state", kind: "app" },
  { how: "in App state, children wrapped in memo", kind: "appMemo" },
  { how: "in a context every field reads", kind: "context" },
  { how: "in an external store, each field selects its value", kind: "store" },
  { how: "in the field's own state", kind: "local" },
] as const;
export type StateHome = (typeof STATE_HOMES)[number];

// App > Header, Sidebar (20 items), Form (50 fields), Table (200 rows); the user types in field 0.
export function formTree(home: StateHome): Comp {
  const k = home.kind;
  const memo = k === "appMemo";
  const many = (n: number, f: (i: number) => Comp) => Array.from({ length: n }, (_, i) => f(i));
  const field = (i: number): Comp => ({
    name: "Field",
    costMs: 0.1,
    memo,
    propsChange: i === 0,
    trigger: (k === "context") || ((k === "local" || k === "store") && i === 0),
    selector: k === "store",
  });
  const form: Comp = { name: "Form", costMs: 0.2, memo: memo || k === "context", propsChange: memo, children: many(50, field) };
  return {
    name: "App",
    costMs: 0.2,
    trigger: k === "app" || k === "appMemo",
    children: [
      { name: "Header", costMs: 0.1, memo },
      { name: "Sidebar", costMs: 0.1, memo, children: many(20, () => ({ name: "Item", costMs: 0.05 })) },
      k === "context" ? { name: "FormProvider", costMs: 0.1, trigger: true, children: [form] } : form,
      { name: "Table", costMs: 0.5, memo, children: many(200, () => ({ name: "Row", costMs: 0.25 })) },
    ],
  };
}

export function keystrokeCost(home: StateHome) {
  const r = renderPass(formTree(home));
  return { renders: r.renders, compares: r.compares, ms: Math.round((r.ms + r.compares * COMPARE_MS) * 1000) / 1000 };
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
