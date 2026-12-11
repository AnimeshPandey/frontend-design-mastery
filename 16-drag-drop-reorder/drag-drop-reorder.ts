/**
 * ReorderController: pointer + keyboard reorder that always yields a permutation of ids.
 */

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
