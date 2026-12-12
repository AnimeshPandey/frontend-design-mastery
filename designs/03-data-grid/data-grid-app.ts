/**
 * Design 03 — Data grid: virtualize (11) + undo (15) + batched layout (04) + focus (14).
 */
import {
  batchedReadWrite,
  interleavedReadWrite,
  LayoutModel,
} from "../../chapters/part-01/04-layout-thrashing/layout-thrashing.js";
import { virtualize } from "../../chapters/part-03/11-virtualized-list/virtualized-list.js";
import { createListbox } from "../../chapters/part-03/14-selection-and-focus/selection-and-focus.js";
import {
  createHistoryStack,
  type Command,
} from "../../chapters/part-03/15-undo-redo/undo-redo.js";

export type CellMap = Record<string, string>;

export type DataGridApp = {
  window(scrollTop: number): { start: number; end: number; nodeCount: number };
  edit(row: number, col: number, value: string): void;
  undo(): void;
  redo(): void;
  moveFocus(delta: number): void;
  redrawBatched(n: number): number;
  redrawInterleaved(n: number): number;
  get(row: number, col: number): string;
  readonly focusIndex: number;
  readonly rowCount: number;
};

function cellKey(row: number, col: number) {
  return `${row}:${col}`;
}

export function createDataGridApp(opts: {
  rowCount: number;
  colCount: number;
  rowHeight: number;
  viewportHeight: number;
  overscan: number;
}): DataGridApp {
  const history = createHistoryStack<CellMap>({});
  const focus = createListbox({ size: opts.rowCount * opts.colCount });

  return {
    window(scrollTop) {
      const win = virtualize({
        rowCount: opts.rowCount,
        rowHeight: opts.rowHeight,
        viewportHeight: opts.viewportHeight,
        overscan: opts.overscan,
        scrollTop,
      });
      return {
        start: win.start,
        end: win.end,
        nodeCount: win.visibleCount,
      };
    },
    edit(row, col, value) {
      const k = cellKey(row, col);
      const cmd: Command<CellMap> = {
        id: `edit-${k}-${value}`,
        label: `edit ${k}`,
        apply: (s) => ({ ...s, [k]: value }),
        invert: (before) => ({
          id: `undo-${k}`,
          label: `undo ${k}`,
          apply: () => ({ ...before }),
          invert: () => cmd,
        }),
      };
      history.execute(cmd);
    },
    undo() {
      history.undo();
    },
    redo() {
      history.redo();
    },
    moveFocus(delta) {
      focus.move(delta);
    },
    redrawBatched(n) {
      return batchedReadWrite(n, new LayoutModel()).layouts;
    },
    redrawInterleaved(n) {
      return interleavedReadWrite(n, new LayoutModel()).layouts;
    },
    get(row, col) {
      return history.state[cellKey(row, col)] ?? "";
    },
    get focusIndex() {
      return focus.activeIndex;
    },
    get rowCount() {
      return opts.rowCount;
    },
  };
}
