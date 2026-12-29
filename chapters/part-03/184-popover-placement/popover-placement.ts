/**
 * Where a popover goes: which side, how far to slide, how tall it may be, and
 * when to hide it. Plain rectangles in viewport coordinates, no DOM.
 */

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;
export type Side = "top" | "bottom" | "left" | "right";
export type Align = "start" | "center" | "end";

export type Options = {
  side?: Side;
  align?: Align;
  /** Space between the anchor and the popover. */
  gap?: number;
  /** Space kept free inside the boundary. */
  padding?: number;
  /** "start" is the right hand edge under or over the anchor. */
  rtl?: boolean;
  /** The side chosen last time. It is kept while it still fits. */
  previous?: Side;
};

export type Placed = Rect & {
  side: Side;
  /** Set when the popover is taller or wider than the room, so it must scroll. */
  maxWidth?: number;
  maxHeight?: number;
  /** Where the arrow goes, along the edge that faces the anchor. */
  arrow: number;
  /** The anchor is out of sight, so the popover should be too. */
  hidden: boolean;
};

/** How much more room the other side needs before a popover that fits neither moves. */
const STICKY = 48;
const OPPOSITE: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };
const vertical = (side: Side) => side === "top" || side === "bottom";
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));
const right = (r: Rect) => r.x + r.width;
const bottom = (r: Rect) => r.y + r.height;

/** The part of the viewport that every clipping ancestor still shows. */
export function clippingRect(viewport: Rect, clippers: Rect[]): Rect {
  return clippers.reduce<Rect>((area, c) => {
    const x = Math.max(area.x, c.x);
    const y = Math.max(area.y, c.y);
    return { x, y, width: Math.max(0, Math.min(right(area), right(c)) - x), height: Math.max(0, Math.min(bottom(area), bottom(c)) - y) };
  }, viewport);
}

/** How far a rectangle sticks out of the boundary on each edge. Zero when it does not. */
export function overflow(rect: Rect, boundary: Rect): Record<Side, number> {
  return {
    top: Math.max(0, boundary.y - rect.y),
    left: Math.max(0, boundary.x - rect.x),
    bottom: Math.max(0, bottom(rect) - bottom(boundary)),
    right: Math.max(0, right(rect) - right(boundary)),
  };
}

/** The free space between the anchor and the boundary on one side. */
export function room(anchor: Rect, boundary: Rect, side: Side, gap = 0, padding = 0): number {
  const space = {
    top: anchor.y - boundary.y,
    bottom: bottom(boundary) - bottom(anchor),
    left: anchor.x - boundary.x,
    right: right(boundary) - right(anchor),
  }[side];
  return Math.max(0, space - gap - padding);
}

/** The position before anything is corrected. */
export function basePosition(anchor: Rect, size: Size, options: Options = {}): Point {
  const { side = "bottom", align = "center", gap = 0, rtl = false } = options;
  // Under or over the anchor, "start" follows the writing direction. Beside it, "start" is the top.
  const along = (from: number, length: number, own: number, mirrored: boolean) => {
    const at = mirrored && align !== "center" ? (align === "start" ? "end" : "start") : align;
    return at === "start" ? from : at === "end" ? from + length - own : from + (length - own) / 2;
  };
  if (vertical(side)) {
    return {
      x: along(anchor.x, anchor.width, size.width, rtl),
      y: side === "top" ? anchor.y - size.height - gap : bottom(anchor) + gap,
    };
  }
  return {
    x: side === "left" ? anchor.x - size.width - gap : right(anchor) + gap,
    y: along(anchor.y, anchor.height, size.height, false),
  };
}

/**
 * `natural` is the size the popover would like to be, not the size it was last
 * capped to. Feed the capped size back and it never grows again when room returns.
 */
export function place(anchor: Rect, natural: Size, boundary: Rect, options: Options = {}): Placed {
  const { side: preferred = "bottom", gap = 0, padding = 0, previous } = options;
  const need = (side: Side) => (vertical(side) ? natural.height : natural.width);
  const fits = (side: Side) => room(anchor, boundary, side, gap, padding) >= need(side);

  // Flip. Keep the last side while it fits, then try the preferred one and its opposite.
  const order: Side[] = [...(previous ? [previous] : []), preferred, OPPOSITE[preferred]];
  const space = (side: Side) => room(anchor, boundary, side, gap, padding);
  // Neither fits: take the roomier of the two and make the popover scroll. The
  // last side is kept unless the other is clearly roomier, or it would flap here too.
  const roomier = () => {
    const best = space(OPPOSITE[preferred]) > space(preferred) ? OPPOSITE[preferred] : preferred;
    return previous && order.includes(previous) && space(best) - space(previous) <= STICKY ? previous : best;
  };
  const side = order.find(fits) ?? roomier();

  // Size.
  const available = space(side);
  const inner = { width: Math.max(0, boundary.width - 2 * padding), height: Math.max(0, boundary.height - 2 * padding) };
  const limit: Size = vertical(side) ? { width: inner.width, height: available } : { width: available, height: inner.height };
  const size = { width: Math.min(natural.width, limit.width), height: Math.min(natural.height, limit.height) };
  let { x, y } = basePosition(anchor, size, { ...options, side });

  // Shift along the other axis, but never so far that it stops touching the anchor's span.
  const slide = (at: number, own: number, low: number, high: number, from: number, length: number) =>
    clamp(clamp(at, low + padding, high - padding - own), from - own, from + length);
  if (vertical(side)) x = slide(x, size.width, boundary.x, right(boundary), anchor.x, anchor.width);
  else y = slide(y, size.height, boundary.y, bottom(boundary), anchor.y, anchor.height);

  // The arrow points at the middle of the anchor, and stays clear of the corners.
  const corner = 12;
  const middle = vertical(side) ? anchor.x + anchor.width / 2 - x : anchor.y + anchor.height / 2 - y;
  const edge = vertical(side) ? size.width : size.height;

  const hidden = right(anchor) <= boundary.x || anchor.x >= right(boundary) || bottom(anchor) <= boundary.y || anchor.y >= bottom(boundary);

  return {
    x,
    y,
    ...size,
    side,
    ...(size.width < natural.width ? { maxWidth: size.width } : {}),
    ...(size.height < natural.height ? { maxHeight: size.height } : {}),
    arrow: clamp(middle, corner, edge - corner),
    hidden,
  };
}

/**
 * The coordinates to write. A transformed or filtered ancestor becomes the
 * containing block even for position: fixed, so viewport numbers must be moved
 * into its space.
 */
export function toContainingBlock(point: Point, containingBlock: Point | null): Point {
  return containingBlock ? { x: point.x - containingBlock.x, y: point.y - containingBlock.y } : point;
}

// Reference solutions.

/** With no preference, take the side that shows the most of the popover. */
export function autoSide(anchor: Rect, natural: Size, boundary: Rect, options: { gap?: number; padding?: number } = {}): Side {
  const { gap = 0, padding = 0 } = options;
  const inner = { width: Math.max(0, boundary.width - 2 * padding), height: Math.max(0, boundary.height - 2 * padding) };
  const shown = (side: Side) => {
    const free = room(anchor, boundary, side, gap, padding);
    return side === "top" || side === "bottom"
      ? Math.min(natural.width, inner.width) * Math.min(natural.height, free)
      : Math.min(natural.width, free) * Math.min(natural.height, inner.height);
  };
  // Earlier sides win a tie, so only a strictly larger area replaces the best.
  return (["bottom", "top", "right", "left"] as const).reduce<Side>((best, side) => (shown(side) > shown(best) ? side : best), "bottom");
}

/** The point an opening animation should grow from: the arrow, on the edge facing the anchor. */
export function transformOrigin(placed: Pick<Placed, "side" | "width" | "height" | "arrow">): string {
  const { side, width, height, arrow } = placed;
  const [x, y] = side === "bottom" ? [arrow, 0] : side === "top" ? [arrow, height] : side === "right" ? [0, arrow] : [width, arrow];
  return `${x}px ${y}px`;
}
