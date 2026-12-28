/**
 * How a single flex line shares out space, following "Resolving Flexible Lengths" in
 * CSS Flexible Box Layout Level 1. Sizes are content box pixels: no padding, border or margin.
 */
export type Item = {
  name: string;
  /** Flex base size: flex-basis, or width, or the content's own size. */
  basis: number;
  grow: number;
  shrink: number;
  /** Used minimum. For `min-width: auto` pass `autoMinimum(...)`. */
  min?: number;
  max?: number;
};

export type Round = { freeSpace: number; frozen: string[] };
export type Layout = { sizes: number[]; rounds: Round[] };

/** The size an item may not shrink below when its min-width is `auto` and it does not scroll. */
export function autoMinimum(minContent: number, specifiedWidth?: number, maxWidth?: number): number {
  return Math.min(minContent, specifiedWidth ?? Infinity, maxWidth ?? Infinity);
}

const clamp = (size: number, item: Item): number => Math.max(item.min ?? 0, Math.min(size, item.max ?? Infinity), 0);

export function resolveLine(items: Item[], container: number, gap = 0): Layout {
  const space = container - gap * Math.max(0, items.length - 1);
  const hypothetical = items.map((item) => clamp(item.basis, item));
  const growing = hypothetical.reduce((sum, size) => sum + size, 0) < space;
  const factor = (item: Item): number => (growing ? item.grow : item.shrink);

  const target = items.map((item) => item.basis);
  const frozen = items.map((item, i) => {
    const inflexible = factor(item) === 0 || (growing ? item.basis > hypothetical[i]! : item.basis < hypothetical[i]!);
    if (inflexible) target[i] = hypothetical[i]!;
    return inflexible;
  });

  const freeSpace = (): number => space - items.reduce((sum, item, i) => sum + (frozen[i] ? target[i]! : item.basis), 0);
  const initial = freeSpace();
  const rounds: Round[] = [];

  while (frozen.includes(false)) {
    const open = items.map((_, i) => i).filter((i) => !frozen[i]);
    let remaining = freeSpace();
    const factors = open.reduce((sum, i) => sum + factor(items[i]!), 0);
    // Factors that add up to less than 1 take only that share of the space.
    if (factors < 1 && Math.abs(initial * factors) < Math.abs(remaining)) remaining = initial * factors;

    // Shrinking is weighted by size: a wide item gives up more than a narrow one.
    const weights = open.reduce((sum, i) => sum + factor(items[i]!) * (growing ? 1 : items[i]!.basis), 0);
    let violation = 0;
    const adjust = open.map((i) => {
      const item = items[i]!;
      const weight = factor(item) * (growing ? 1 : item.basis);
      const wanted = item.basis + (weights === 0 ? 0 : (remaining * weight) / weights);
      const clamped = clamp(wanted, item);
      target[i] = clamped;
      violation += clamped - wanted;
      return { i, delta: clamped - wanted };
    });

    // Freeze the items that hit a limit on the side that dominates; with no violation, all of them.
    const freeze = Math.abs(violation) < 1e-9 ? adjust : adjust.filter((a) => (violation > 0 ? a.delta > 0 : a.delta < 0));
    for (const { i } of freeze) frozen[i] = true;
    rounds.push({ freeSpace: remaining, frozen: freeze.map(({ i }) => items[i]!.name) });
  }
  return { sizes: target, rounds };
}

/**
 * The common mental model: take the overflow (or the spare room) and split it by the flex factor alone.
 * It ignores that shrinking is weighted by size, and it ignores min and max.
 */
export function naiveLine(items: Item[], container: number, gap = 0): number[] {
  const free = container - gap * Math.max(0, items.length - 1) - items.reduce((sum, item) => sum + item.basis, 0);
  const factors = items.reduce((sum, item) => sum + (free > 0 ? item.grow : item.shrink), 0);
  return items.map((item) => item.basis + (factors === 0 ? 0 : (free * (free > 0 ? item.grow : item.shrink)) / factors));
}

export type Flex = { grow: number; shrink: number; basis: string };

/** The `flex` shorthand with what was left out filled in. */
export function parseFlex(value: string): Flex {
  const text = value.trim();
  if (text === "initial") return { grow: 0, shrink: 1, basis: "auto" };
  if (text === "auto") return { grow: 1, shrink: 1, basis: "auto" };
  if (text === "none") return { grow: 0, shrink: 0, basis: "auto" };
  const numbers: number[] = [];
  let basis: string | undefined;
  for (const part of text.split(/\s+/)) {
    if (numbers.length < 2 && /^\d*\.?\d+$/.test(part)) numbers.push(Number(part));
    else basis = part;
  }
  return { grow: numbers[0] ?? 1, shrink: numbers[1] ?? 1, basis: basis ?? "0%" };
}

/** Which item indexes share each line under `flex-wrap: wrap`. */
export function flexLines(items: Array<{ basis: number; min?: number; max?: number }>, container: number, gap = 0): number[][] {
  const lines: number[][] = [];
  let used = 0;
  items.forEach((item, i) => {
    const size = Math.max(item.min ?? 0, Math.min(item.basis, item.max ?? Infinity));
    const line = lines[lines.length - 1];
    if (line && used + gap + size <= container) {
      line.push(i);
      used += gap + size;
    } else {
      lines.push([i]);
      used = size;
    }
  });
  return lines;
}
