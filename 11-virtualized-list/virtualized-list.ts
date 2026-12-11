/**
 * Window a long list: only mount rows that intersect the viewport (+ overscan).
 */

export type VirtualizerInput = {
  rowCount: number;
  rowHeight: number;
  viewportHeight: number;
  overscan?: number;
  scrollTop: number;
};

export type VirtualizerWindow = {
  start: number;
  end: number;
  offsetY: number;
  totalHeight: number;
  visibleCount: number;
};

export function virtualize(input: VirtualizerInput): VirtualizerWindow {
  const { rowCount, rowHeight, viewportHeight, scrollTop } = input;
  const overscan = input.overscan ?? 2;
  if (rowCount < 0) throw new Error("rowCount must be >= 0");
  if (rowHeight <= 0) throw new Error("rowHeight must be > 0");
  if (viewportHeight < 0) throw new Error("viewportHeight must be >= 0");

  const totalHeight = rowCount * rowHeight;
  const clampedScroll = Math.min(
    Math.max(0, scrollTop),
    Math.max(0, totalHeight - viewportHeight),
  );
  const firstVisible = Math.floor(clampedScroll / rowHeight);
  const visibleCount = Math.ceil(viewportHeight / rowHeight);
  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(rowCount, firstVisible + visibleCount + overscan);
  const offsetY = start * rowHeight;

  return {
    start,
    end,
    offsetY,
    totalHeight,
    visibleCount: Math.max(0, end - start),
  };
}

export type VariableInput = {
  rowCount: number;
  estimateHeight: (index: number) => number;
  measurements: ReadonlyMap<number, number>;
  viewportHeight: number;
  overscan?: number;
  scrollTop: number;
};

export function virtualizeVariable(input: VariableInput): VirtualizerWindow {
  const { rowCount, estimateHeight, measurements, viewportHeight } = input;
  const overscan = input.overscan ?? 2;
  const offsets = new Array<number>(rowCount + 1);
  offsets[0] = 0;
  for (let i = 0; i < rowCount; i++) offsets[i + 1] = offsets[i]! + (measurements.get(i) ?? estimateHeight(i));
  const totalHeight = offsets[rowCount]!;
  const top = Math.min(Math.max(0, input.scrollTop), Math.max(0, totalHeight - viewportHeight));
  let first = 0;
  while (first < rowCount - 1 && offsets[first + 1]! <= top) first++;
  let last = first;
  while (last < rowCount && offsets[last]! < top + viewportHeight) last++;
  const start = Math.max(0, first - overscan);
  const end = Math.min(rowCount, last + overscan);
  return { start, end, offsetY: offsets[start]!, totalHeight, visibleCount: Math.max(0, end - start) };
}

export type GridInput = {
  rowCount: number;
  columnCount: number;
  rowHeight: number;
  columnWidth: number;
  viewportWidth: number;
  viewportHeight: number;
  overscan?: number;
  scrollLeft: number;
  scrollTop: number;
};

export function virtualizeGrid(input: GridInput) {
  const rows = virtualize({
    rowCount: input.rowCount,
    rowHeight: input.rowHeight,
    viewportHeight: input.viewportHeight,
    overscan: input.overscan,
    scrollTop: input.scrollTop,
  });
  const cols = virtualize({
    rowCount: input.columnCount,
    rowHeight: input.columnWidth,
    viewportHeight: input.viewportWidth,
    overscan: input.overscan,
    scrollTop: input.scrollLeft,
  });
  return {
    rowStart: rows.start,
    rowEnd: rows.end,
    colStart: cols.start,
    colEnd: cols.end,
    offsetY: rows.offsetY,
    offsetX: cols.offsetY,
    totalHeight: rows.totalHeight,
    totalWidth: cols.totalHeight,
  };
}
