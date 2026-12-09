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
