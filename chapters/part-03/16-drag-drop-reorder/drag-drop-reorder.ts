/**
 * ReorderController: pointer + keyboard reorder that always yields a permutation of ids.
 */

import type { Rng } from "../../../lib/rng.js";
export type ReorderController = {
  readonly ids: ReadonlyArray<string>;
  readonly draggingId: string | null;
  readonly hoverIndex: number | null;
  beginDrag(id: string): void;
  hoverAt(index: number): void;
  drop(): boolean;
  cancel(): void;
  moveWithKeyboard(id: string, delta: number): void;
};

export function createReorderController(initialIds: string[]): ReorderController {
  let ids = [...initialIds];
  let draggingId: string | null = null;
  let fromIndex: number | null = null;
  let hoverIndex: number | null = null;

  const indexOf = (id: string) => ids.indexOf(id);

  return {
    get ids() {
      return ids;
    },
    get draggingId() {
      return draggingId;
    },
    get hoverIndex() {
      return hoverIndex;
    },
    beginDrag(id: string) {
      const i = indexOf(id);
      if (i < 0) return;
      draggingId = id;
      fromIndex = i;
      hoverIndex = i;
    },
    hoverAt(index: number) {
      if (draggingId === null) return;
      if (index < 0 || index >= ids.length) return;
      hoverIndex = index;
    },
    drop() {
      if (draggingId === null || fromIndex === null || hoverIndex === null) {
        return false;
      }
      const next = [...ids];
      const [item] = next.splice(fromIndex, 1);
      if (item === undefined) return false;
      next.splice(hoverIndex, 0, item);
      ids = next;
      draggingId = null;
      fromIndex = null;
      hoverIndex = null;
      return true;
    },
    cancel() {
      draggingId = null;
      fromIndex = null;
      hoverIndex = null;
    },
    moveWithKeyboard(id: string, delta: number) {
      const i = indexOf(id);
      if (i < 0) return;
      const j = Math.min(ids.length - 1, Math.max(0, i + delta));
      if (j === i) return;
      const next = [...ids];
      const [item] = next.splice(i, 1);
      if (item === undefined) return;
      next.splice(j, 0, item);
      ids = next;
    },
  };
}

export function isPermutation(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

export type Move = [from: number, to: number];

export function localMoves(rng: Rng, n: number, count: number): Move[] {
  return Array.from({ length: count }, () => {
    const from = Math.floor(rng.next() * n);
    return [from, Math.min(n - 1, Math.max(0, from + Math.floor((rng.next() - 0.5) * 40)))];
  });
}

// Digit strings read as fractions (0.xyz); returns a key strictly between a and b, where b null means 1.
export function midKey(a: string, b: string | null): string {
  let n = 0;
  while (b !== null && (a[n] ?? "0") === b[n]) n++;
  const prefix = b === null ? "" : b.slice(0, n);
  const da = Number(a[n] ?? "0");
  const db = b === null || n >= b.length ? 10 : Number(b[n]);
  if (db - da > 1) return prefix + String(Math.floor((da + db) / 2));
  return prefix + String(da) + midKey(a.slice(n + 1), null);
}

export const ORDERINGS = [
  { how: "save the whole order", kind: "whole" },
  { how: "renumber integer positions", kind: "renumber" },
  { how: "fractional index as a float, renumber all when it runs out", kind: "float" },
  { how: "fractional index as a digit string", kind: "string" },
] as const;
export type Ordering = (typeof ORDERINGS)[number];

// Consecutive moves are treated as two people saving at once from the same starting order.
export function orderingCost(n: number, moves: Move[], o: Ordering) {
  let rows = 0;
  let lost = 0;
  let longest = 0;
  if (o.kind === "whole" || o.kind === "renumber") {
    for (const [f, t] of moves) rows += o.kind === "whole" ? n : Math.abs(f - t) + 1;
    for (let i = 0; i + 1 < moves.length; i += 2) {
      const [a, b] = [moves[i]!, moves[i + 1]!];
      const overlap = Math.max(Math.min(...a), Math.min(...b)) <= Math.min(Math.max(...a), Math.max(...b));
      if (o.kind === "whole" || overlap) lost++;
    }
    return { rows, lost, longest: o.kind === "whole" ? 0 : String(n).length };
  }
  const digits = String(n + 1).length + 1;
  let keys: (number | string)[] = Array.from({ length: n }, (_, i) =>
    o.kind === "float" ? i + 1 : String(Math.round(((i + 1) / (n + 1)) * 10 ** digits)).padStart(digits, "0").replace(/0+$/, ""),
  );
  for (const [f, t] of moves) {
    keys.splice(f, 1);
    const lo = keys[t - 1];
    const hi = keys[t];
    let key: number | string;
    if (o.kind === "float") {
      const a = (lo as number | undefined) ?? 0;
      key = hi === undefined ? a + 1 : (a + (hi as number)) / 2;
      if (key <= a || (hi !== undefined && key >= (hi as number))) {
        keys.splice(t, 0, 0);
        keys = keys.map((_, i) => i + 1);
        rows += n;
        continue;
      }
    } else key = midKey((lo as string | undefined) ?? "", (hi as string | undefined) ?? null);
    keys.splice(t, 0, key);
    rows++;
    longest = Math.max(longest, String(key).length);
  }
  return { rows, lost, longest: o.kind === "float" ? 8 : longest };
}

export function createMultiReorder(initialIds: string[]) {
  let ids = [...initialIds];
  let selected = new Set<string>();
  return {
    get ids(): readonly string[] {
      return ids;
    },
    select(next: string[]) {
      selected = new Set(next.filter((id) => ids.includes(id)));
    },
    moveSelectionTo(to: number) {
      const block = ids.filter((id) => selected.has(id));
      if (block.length === 0) return;
      const first = ids.indexOf(block[0]!);
      const rest = ids.filter((id) => !selected.has(id));
      const start = Math.min(rest.length, Math.max(0, to > first ? to - (block.length - 1) : to));
      ids = [...rest.slice(0, start), ...block, ...rest.slice(start)];
    },
  };
}

export function createAutoScrollReorder(opts: {
  ids: string[];
  viewport: number;
  edge: number;
  rowHeight?: number;
  maxSpeedPxPerMs?: number;
}) {
  const ctrl = createReorderController(opts.ids);
  const rowHeight = opts.rowHeight ?? 40;
  const maxSpeed = opts.maxSpeedPxPerMs ?? 0.5;
  const maxScroll = Math.max(0, opts.ids.length * rowHeight - opts.viewport);
  let pointer = 0;
  let scrollOffset = 0;
  return {
    get scrollOffset() {
      return scrollOffset;
    },
    controller: ctrl,
    beginDrag: (id: string) => ctrl.beginDrag(id),
    pointerY(y: number) {
      pointer = y;
    },
    tick(dtMs: number) {
      if (ctrl.draggingId === null) return;
      const bottomDepth = pointer - (opts.viewport - opts.edge);
      const topDepth = opts.edge - pointer;
      const depth = bottomDepth > 0 ? bottomDepth : topDepth > 0 ? -topDepth : 0;
      const speed = maxSpeed * Math.min(1, Math.abs(depth) / opts.edge) * Math.sign(depth);
      scrollOffset = Math.min(maxScroll, Math.max(0, scrollOffset + speed * dtMs));
      ctrl.hoverAt(Math.min(opts.ids.length - 1, Math.floor((scrollOffset + pointer) / rowHeight)));
    },
  };
}
