/**
 * A tree with lazy folders: which boxes are ticked, which rows are on screen,
 * and where the keyboard goes. Nothing here touches the DOM.
 */

export type Item = { id: string; label: string; folder?: boolean };
export type TreeNode = {
  id: string;
  label: string;
  parent: string | null;
  folder: boolean;
  /** null until the folder has been fetched. */
  children: string[] | null;
};

export class Tree {
  readonly nodes = new Map<string, TreeNode>();
  roots: string[] = [];
  /** Which folder holds what. Also filled for saved choices whose folders are not loaded yet. */
  private readonly parents = new Map<string, string | null>();

  /** Put the children of a folder in place. `parent` null sets the top level. */
  setChildren(parent: string | null, items: Item[]): void {
    for (const item of items) {
      const folder = item.folder ?? false;
      // A folder that was already loaded keeps what it holds across a refresh.
      const old = this.nodes.get(item.id);
      const kept = old?.folder ? old.children : null;
      this.parents.set(item.id, parent);
      this.nodes.set(item.id, { id: item.id, label: item.label, parent, folder, children: folder ? kept : [] });
    }
    const ids = items.map((i) => i.id);
    if (parent === null) this.roots = ids;
    else this.get(parent).children = ids;
  }

  get(id: string): TreeNode {
    const node = this.nodes.get(id);
    if (!node) throw new Error(`no node ${id}`);
    return node;
  }

  /** A saved choice comes with its path, top folder first, the chosen item last. */
  remember(path: string[]): void {
    path.forEach((id, i) => this.parents.set(id, i === 0 ? null : path[i - 1]!));
  }

  /** Parent, grandparent and so on. */
  *ancestors(id: string): Generator<string> {
    let at = this.parents.get(id);
    if (at === undefined) throw new Error(`no path to ${id}`);
    for (; at !== null; at = this.parents.get(at)!) yield at;
  }
}

/**
 * Only the choices the person made: "this folder: yes", "this file: no".
 * Everything else takes the answer of its nearest marked ancestor, so a child
 * that arrives later is already right.
 */
export type Marks = Map<string, boolean>;

export function isChecked(tree: Tree, marks: Marks, id: string): boolean {
  const own = marks.get(id);
  if (own !== undefined) return own;
  for (const up of tree.ancestors(id)) {
    const mark = marks.get(up);
    if (mark !== undefined) return mark;
  }
  return false;
}

/** Tick or untick a node and everything in it. */
export function setChecked(tree: Tree, marks: Marks, id: string, value: boolean): void {
  for (const marked of [...marks.keys()]) {
    for (const up of tree.ancestors(marked)) {
      if (up === id) marks.delete(marked);
    }
  }
  const parent: string | null = tree.ancestors(id).next().value ?? null;
  const inherited = parent === null ? false : isChecked(tree, marks, parent);
  if (inherited === value) marks.delete(id);
  else marks.set(id, value);
}

export type BoxState = "checked" | "unchecked" | "mixed";

/** Every node with a mark somewhere below it. Build once per render. */
export function foldersWithMarksBelow(tree: Tree, marks: Marks): Set<string> {
  const out = new Set<string>();
  for (const marked of marks.keys()) {
    for (const up of tree.ancestors(marked)) out.add(up);
  }
  return out;
}

/** What the box shows. It only looks inside folders that hold a mark, and at each node once. */
export function boxState(tree: Tree, marks: Marks, id: string, below: Set<string>): BoxState {
  const own: BoxState = isChecked(tree, marks, id) ? "checked" : "unchecked";
  const { children } = tree.get(id);
  if (!below.has(id)) return own;
  // A choice inside a folder that is not loaded differs from what the folder inherits.
  if (children === null) return "mixed";
  let first: BoxState | undefined;
  for (const child of children) {
    const state = boxState(tree, marks, child, below);
    if (state === "mixed" || (first !== undefined && state !== first)) return "mixed";
    first = state;
  }
  return first ?? own;
}

/** What Space does: a ticked box is cleared, an empty or mixed one is ticked. */
export function toggle(tree: Tree, marks: Marks, id: string): void {
  setChecked(tree, marks, id, boxState(tree, marks, id, foldersWithMarksBelow(tree, marks)) !== "checked");
}

export type Row = { id: string; level: number; pos: number; size: number };

/** The rows on screen, top to bottom, with what a screen reader is told about each. */
export function visibleRows(tree: Tree, open: Set<string>, ids = tree.roots, level = 1, out: Row[] = []): Row[] {
  ids.forEach((id, i) => {
    out.push({ id, level, pos: i + 1, size: ids.length });
    const { children } = tree.get(id);
    if (open.has(id) && children) visibleRows(tree, open, children, level + 1, out);
  });
  return out;
}

export type Move = { focus: string; open?: { id: string; value: boolean } };
export type Key = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End";

/** The keys of the WAI-ARIA tree view pattern. Focus is a node id, never a row number. */
export function keyMove(tree: Tree, rows: Row[], open: Set<string>, focus: string, key: Key): Move {
  const at = rows.findIndex((r) => r.id === focus);
  const node = tree.get(focus);
  const stay: Move = { focus };
  const go = (index: number): Move => ({ focus: rows[index]?.id ?? focus });
  if (key === "ArrowUp") return go(at - 1);
  if (key === "ArrowDown") return go(at + 1);
  if (key === "Home") return go(0);
  if (key === "End") return go(rows.length - 1);
  if (key === "ArrowRight") {
    if (!node.folder) return stay;
    if (!open.has(focus)) return { focus, open: { id: focus, value: true } };
    return { focus: node.children?.[0] ?? focus };
  }
  if (node.folder && open.has(focus)) return { focus, open: { id: focus, value: false } };
  return { focus: node.parent ?? focus };
}

/** If the focused row was hidden by closing a folder, the folder takes the focus. */
export function visibleFocus(tree: Tree, rows: Row[], focus: string): string {
  const shown = new Set(rows.map((r) => r.id));
  if (shown.has(focus)) return focus;
  for (const up of tree.ancestors(focus)) {
    if (shown.has(up)) return up;
  }
  return rows[0]?.id ?? focus;
}

/** Fetches a folder once at a time. The newest request decides, and every caller follows it. */
export function createLoader(tree: Tree, fetchChildren: (id: string) => Promise<Item[]>) {
  const newest = new Map<string, Promise<void>>();
  const waiting = new Set<string>();

  const start = (id: string): Promise<void> => {
    let mine: Promise<void> | undefined;
    const settle = (apply: () => void): Promise<void> | undefined => {
      // A newer request has taken over: follow it, whatever this one brought.
      if (newest.get(id) !== mine) return newest.get(id);
      waiting.delete(id);
      apply();
      return undefined;
    };
    // The executor turns a fetch that throws at once into a rejection.
    mine = new Promise<Item[]>((done) => done(fetchChildren(id))).then(
      (items) => settle(() => tree.setChildren(id, items)),
      (error: unknown) =>
        settle(() => {
          throw error;
        }),
    );
    newest.set(id, mine);
    waiting.add(id);
    return mine;
  };

  return {
    /** For opening a folder: does nothing if it is loaded or already on the way. */
    load(id: string): Promise<void> {
      if (tree.get(id).children !== null) return Promise.resolve();
      return waiting.has(id) ? newest.get(id)! : start(id);
    },
    /** For "refresh": always asks again. If it fails, the folder keeps what it had. */
    refresh: (id: string): Promise<void> => start(id),
    pending: (id: string): boolean => waiting.has(id),
  };
}

/** Challenge 1: the row that type-ahead moves to. */
export function typeAhead(rows: Row[], labelOf: (id: string) => string, focus: string, typed: string): string {
  const repeated = [...typed].every((c) => c === typed[0]);
  const wanted = (repeated ? typed.slice(0, 1) : typed).toLowerCase();
  const at = rows.findIndex((r) => r.id === focus);
  // One letter moves on from the focused row; a longer word may still be that row.
  const start = repeated ? at + 1 : at;
  for (let step = 0; step < rows.length; step++) {
    const row = rows[(start + step + rows.length) % rows.length]!;
    if (wanted && labelOf(row.id).toLowerCase().startsWith(wanted)) return row.id;
  }
  return focus;
}

/** Challenge 2: the ids a shift click covers. */
export function rangeBetween(rows: Row[], from: string, to: string): string[] | null {
  const a = rows.findIndex((r) => r.id === from);
  const b = rows.findIndex((r) => r.id === to);
  if (a < 0 || b < 0) return null;
  return rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((r) => r.id);
}
