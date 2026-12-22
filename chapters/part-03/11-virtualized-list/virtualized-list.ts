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
  const lastVisible = Math.ceil((clampedScroll + viewportHeight) / rowHeight);
  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(rowCount, lastVisible + overscan);
  const offsetY = start * rowHeight;

  return {
    start,
    end,
    offsetY,
    totalHeight,
    visibleCount: Math.max(0, end - start),
  };
}

export const OVERSCANS = [
  { how: "overscan 0", ahead: 0, behind: 0 },
  { how: "overscan 3 each way", ahead: 3, behind: 3 },
  { how: "overscan 10 each way", ahead: 10, behind: 10 },
  { how: "10 ahead in the scroll direction, 1 behind", ahead: 10, behind: 1 },
] as const;
export type Overscan = (typeof OVERSCANS)[number];

// The rows painted in a frame were chosen from the previous frame's scroll position.
export function fling(o: Overscan, v0: number, decay: number, rowHeight = 36, viewport = 600) {
  let top = 0;
  let frames = 0;
  let blankFrames = 0;
  let worstBlank = 0;
  let mounted = 0;
  for (let v = v0; v >= 1; v *= decay) {
    const s = Math.max(0, Math.floor(top / rowHeight) - o.behind);
    const e = Math.ceil((top + viewport) / rowHeight) + o.ahead;
    top += v;
    const vs = Math.floor(top / rowHeight);
    const ve = Math.ceil((top + viewport) / rowHeight);
    const blank = Math.max(0, Math.min(ve, s) - vs) + Math.max(0, ve - Math.max(vs, e));
    frames++;
    mounted += e - s;
    if (blank > 0) blankFrames++;
    worstBlank = Math.max(worstBlank, blank);
  }
  return { rows: Math.round((mounted / frames) * 10) / 10, frames, blankFrames, worstBlank };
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
