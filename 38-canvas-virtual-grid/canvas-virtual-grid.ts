/**
 * Canvas virtual grid — windowed draw + hit-test for 100k cells.
 */

export type GridInput = {
  rows: number;
  cols: number;
  cellW: number;
  cellH: number;
  viewportW: number;
  viewportH: number;
  scrollX: number;
  scrollY: number;
  overscan?: number;
};

export type DrawWindow = {
  rowStart: number;
  rowEnd: number;
  colStart: number;
  colEnd: number;
  drawCalls: number;
  /** Naive DOM node count if one node per cell. */
  domNodesIfMounted: number;
};

export type Hit = { row: number; col: number; id: string } | null;

export function windowGrid(input: GridInput): DrawWindow {
  const overscan = input.overscan ?? 1;
  const { rows, cols, cellW, cellH, viewportW, viewportH, scrollX, scrollY } = input;
  const rowStart = Math.max(0, Math.floor(scrollY / cellH) - overscan);
  const colStart = Math.max(0, Math.floor(scrollX / cellW) - overscan);
  const visibleRows = Math.ceil(viewportH / cellH);
  const visibleCols = Math.ceil(viewportW / cellW);
  const rowEnd = Math.min(rows, rowStart + visibleRows + overscan * 2);
  const colEnd = Math.min(cols, colStart + visibleCols + overscan * 2);
  const drawCalls = Math.max(0, rowEnd - rowStart) * Math.max(0, colEnd - colStart);
  return {
    rowStart,
    rowEnd,
    colStart,
    colEnd,
    drawCalls,
    domNodesIfMounted: rows * cols,
  };
}

export function hitTest(
  input: GridInput,
  x: number,
  y: number,
): Hit {
  const { cellW, cellH, scrollX, scrollY, rows, cols } = input;
  const col = Math.floor((x + scrollX) / cellW);
  const row = Math.floor((y + scrollY) / cellH);
  if (row < 0 || col < 0 || row >= rows || col >= cols) return null;
  return { row, col, id: `${row}:${col}` };
}

export function dirtyDraw(opts: { cells: number; dirty: number[] }) {
  const valid = new Set(opts.dirty.filter((i) => Number.isInteger(i) && i >= 0 && i < opts.cells));
  return { drawCalls: valid.size, skipped: opts.cells - valid.size };
}

export function createA11yMirror() {
  let active: { row: number; col: number; value?: string } | null = null;
  return {
    focus(row: number, col: number, value?: string) {
      active = { row, col, value };
    },
    activeId: () => (active ? `r${active.row}c${active.col}` : null),
    announcement(): string {
      if (!active) return "";
      const base = `Row ${active.row}, column ${active.col}`;
      return active.value === undefined ? base : `${base}: ${active.value}`;
    },
  };
}
