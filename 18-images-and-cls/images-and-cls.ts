/**
 * Layout-shift scoring for image slots: reserved size → CLS 0 on load.
 */

export type Rect = { x: number; y: number; width: number; height: number };
export type Viewport = { width: number; height: number };

export type ShiftEvent = {
  previous: Rect;
  next: Rect;
  /** fraction of viewport that moved — simplified impact */
};

export function impactFraction(prev: Rect, next: Rect, viewport: Viewport): number {
  const moved = Math.abs(next.y - prev.y) > 0 || Math.abs(next.height - prev.height) > 0
    || Math.abs(next.x - prev.x) > 0 || Math.abs(next.width - prev.width) > 0;
  if (!moved) return 0;
  const area = Math.max(prev.width * prev.height, next.width * next.height);
  const vp = viewport.width * viewport.height;
  if (vp <= 0) return 0;
  return Math.min(1, area / vp);
}

export function distanceFraction(prev: Rect, next: Rect, viewport: Viewport): number {
  const dy = Math.abs(next.y - prev.y) + Math.abs(next.height - prev.height);
  const dx = Math.abs(next.x - prev.x) + Math.abs(next.width - prev.width);
  const dist = dy + dx;
  const maxDim = Math.max(viewport.width, viewport.height);
  if (maxDim <= 0) return 0;
  return Math.min(1, dist / maxDim);
}

/** CLS contribution ≈ impact * distance (simplified textbook model). */
export function layoutShiftScore(
  prev: Rect,
  next: Rect,
  viewport: Viewport,
): number {
  return impactFraction(prev, next, viewport) * distanceFraction(prev, next, viewport);
}

export type ImageSlot = {
  readonly reservedWidth: number;
  readonly reservedHeight: number;
  readonly loaded: boolean;
  readonly box: Rect;
  load(naturalWidth: number, naturalHeight: number): { shift: number };
};

export function createImageSlot(opts: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  viewport: Viewport;
}): ImageSlot {
  const reservedWidth = opts.width ?? 0;
  const reservedHeight = opts.height ?? 0;
  let loaded = false;
  let box: Rect = {
    x: opts.x,
    y: opts.y,
    width: reservedWidth,
    height: reservedHeight,
  };

  return {
    get reservedWidth() {
      return reservedWidth;
    },
    get reservedHeight() {
      return reservedHeight;
    },
    get loaded() {
      return loaded;
    },
    get box() {
      return { ...box };
    },
    load(naturalWidth: number, naturalHeight: number) {
      const prev = { ...box };
      const width = reservedWidth > 0 ? reservedWidth : naturalWidth;
      const height =
        reservedHeight > 0
          ? reservedHeight
          : reservedWidth > 0
            ? Math.round((naturalHeight / naturalWidth) * reservedWidth)
            : naturalHeight;
      box = { x: opts.x, y: opts.y, width, height };
      loaded = true;
      const shift = layoutShiftScore(prev, box, opts.viewport);
      return { shift };
    },
  };
}

export function pickSrcSet(opts: { candidates: { url: string; width: number }[]; cssWidth: number; dpr: number }): string {
  if (opts.candidates.length === 0) throw new Error("pickSrcSet needs at least one candidate");
  const target = opts.cssWidth * opts.dpr;
  const sorted = [...opts.candidates].sort((a, b) => a.width - b.width);
  return (sorted.find((c) => c.width >= target) ?? sorted.at(-1)!).url;
}

export function createLqipSlot(opts: { width: number; height: number; viewport: Viewport; x?: number; y?: number }) {
  const box: Rect = { x: opts.x ?? 0, y: opts.y ?? 0, width: opts.width, height: opts.height };
  let stage: "empty" | "placeholder" | "full" = "empty";
  return {
    get stage() {
      return stage;
    },
    showPlaceholder() {
      stage = "placeholder";
      return { box: { ...box }, shift: 0 };
    },
    showFull(naturalWidth: number, naturalHeight: number) {
      stage = "full";
      const scale = Math.min(box.width / naturalWidth, box.height / naturalHeight);
      const content = { width: naturalWidth * scale, height: naturalHeight * scale };
      return { box: { ...box }, content, shift: layoutShiftScore(box, box, opts.viewport) };
    },
  };
}
