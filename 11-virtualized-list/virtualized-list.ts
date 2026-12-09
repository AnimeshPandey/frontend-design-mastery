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
