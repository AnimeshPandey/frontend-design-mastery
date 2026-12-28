/**
 * A virtual list with rows of unknown height: offsets that update fast, and a reader's place that survives.
 */

/** Row offsets over a binary indexed (Fenwick) tree: changing one height and finding a row are both O(log n). */
export class Offsets {
  /** How many tree cells the updates have written, to compare with rewriting a whole prefix sum array. */
  writes = 0;
  private readonly heights: number[];
  private readonly tree: number[];

  constructor(heights: number[]) {
    this.heights = [...heights];
    this.tree = [0, ...heights];
    for (let i = 1; i < this.tree.length; i++) {
      const parent = i + (i & -i);
      if (parent < this.tree.length) this.tree[parent]! += this.tree[i]!;
    }
  }

  get length(): number {
    return this.heights.length;
  }

  height(index: number): number {
    return this.heights[index]!;
  }

  set(index: number, height: number): void {
    const change = height - this.heights[index]!;
    if (change === 0) return;
    this.heights[index] = height;
    for (let i = index + 1; i < this.tree.length; i += i & -i) {
      this.tree[i]! += change;
      this.writes++;
    }
  }

  /** The distance from the top of the list to the top of row `index`. */
  offsetOf(index: number): number {
    let sum = 0;
    for (let i = index; i > 0; i -= i & -i) sum += this.tree[i]!;
    return sum;
  }

  total(): number {
    return this.offsetOf(this.length);
  }

  /** The row that contains position `y`. Positions outside the list give the first or last row. */
  indexAt(y: number): number {
    let index = 0;
    let rest = y;
    for (let step = 1 << Math.floor(Math.log2(Math.max(1, this.length))); step > 0; step >>= 1) {
      if (index + step <= this.length && this.tree[index + step]! <= rest) {
        index += step;
        rest -= this.tree[index]!;
      }
    }
    return Math.min(index, this.length - 1);
  }
}

/** The reader's place: a row's key, and how far into that row the top of the viewport is. */
export type Anchor = { key: string; offset: number };

export function anchorAt(keys: string[], offsets: Offsets, scrollTop: number): Anchor {
  const index = offsets.indexAt(scrollTop);
  return { key: keys[index]!, offset: scrollTop - offsets.offsetOf(index) };
}

/** The scrollTop that puts the anchor back where it was. */
export function scrollTopFor(keys: string[], offsets: Offsets, anchor: Anchor): number {
  return offsets.offsetOf(keys.indexOf(anchor.key)) + anchor.offset;
}

export type Strategy = "keep the pixel" | "keep the row";

export type ScrollRun = { jumps: number; moved: number; worst: number };

export type ScrollOptions = { estimate: number; viewport: number; overscan: number; step: number; steps: number };

/**
 * A reader starts at the bottom and scrolls up. Rows are measured the first time they are rendered,
 * which changes the heights above the reader. The row at the top before each step should move down by
 * exactly the step. Returns how far the text moved beyond that.
 */
export function scrollUp(real: number[], strategy: Strategy, options: ScrollOptions): ScrollRun {
  const { estimate, viewport, overscan, step, steps } = options;
  const keys = real.map((_, i) => `m${i}`);
  const offsets = new Offsets(real.map(() => estimate));
  const measure = (scrollTop: number): void => {
    const first = Math.max(0, offsets.indexAt(scrollTop) - overscan);
    const last = Math.min(real.length - 1, offsets.indexAt(scrollTop + viewport) + overscan);
    for (let i = first; i <= last; i++) offsets.set(i, real[i]!);
  };
  let scrollTop = offsets.total() - viewport;
  measure(scrollTop);
  scrollTop = offsets.total() - viewport;
  const run: ScrollRun = { jumps: 0, moved: 0, worst: 0 };
  for (let n = 0; n < steps; n++) {
    // Note a row the reader can already see, before the scroll renders anything new.
    const anchor = anchorAt(keys, offsets, scrollTop);
    const wanted = (): number => Math.max(0, scrollTopFor(keys, offsets, anchor) - step);
    scrollTop = Math.max(0, scrollTop - step);
    measure(scrollTop);
    if (strategy === "keep the row") {
      scrollTop = wanted();
      measure(scrollTop); // the corrected window may show a row not measured yet
      scrollTop = wanted();
    }
    const moved = Math.abs(wanted() - scrollTop);
    if (moved > 0) run.jumps++;
    run.moved += moved;
    run.worst = Math.max(run.worst, moved);
  }
  return run;
}

/** Older messages arrive at the top. Returns the key at the top of the viewport afterwards. */
export function prepend(keys: string[], older: string[], scrollTop: number, estimate: number, strategy: Strategy): string {
  const before = new Offsets(keys.map(() => estimate));
  const anchor = anchorAt(keys, before, scrollTop);
  const all = [...older, ...keys];
  const after = new Offsets(all.map(() => estimate));
  const next = strategy === "keep the row" ? scrollTopFor(all, after, anchor) : scrollTop;
  return anchorAt(all, after, next).key;
}

/** Challenge 1: follow a new message only if the reader was at the bottom. */
export function afterAppend(view: { scrollTop: number; viewport: number; total: number }, added: number, tolerance: number): number {
  const { scrollTop, viewport, total } = view;
  if (total - viewport - scrollTop > tolerance) return scrollTop;
  return Math.max(0, total + added - viewport);
}

/** Challenge 2: the anchor if it survived, else the next row that did, else the one before. */
export function survivingAnchor(before: string[], after: string[], key: string): string | null {
  const alive = new Set(after);
  const at = before.indexOf(key);
  const later = before.slice(at).find((k) => alive.has(k));
  return later ?? before.slice(0, at).reverse().find((k) => alive.has(k)) ?? null;
}
