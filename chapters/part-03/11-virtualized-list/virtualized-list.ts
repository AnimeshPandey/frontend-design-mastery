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
