/**
 * Roving tabindex / listbox model: one tab stop, arrow keys move the active item.
 */

export type ListboxOptions = {
  size: number;
  orientation?: "vertical" | "horizontal";
  wrap?: boolean;
};

export type ListboxModel = {
  readonly size: number;
  readonly activeIndex: number;
  readonly activeId: string;
  move(delta: number): void;
  setActive(index: number): void;
  tabIndexFor(index: number): 0 | -1;
  ariaActiveDescendant(): string;
  itemId(index: number): string;
};

export function createListbox(opts: ListboxOptions): ListboxModel {
  if (opts.size < 0) throw new Error("size must be >= 0");
  let activeIndex = opts.size === 0 ? -1 : 0;
  const wrap = opts.wrap ?? true;

  const clamp = (i: number) => {
    if (opts.size === 0) return -1;
    if (wrap) {
      const m = ((i % opts.size) + opts.size) % opts.size;
      return m;
    }
    return Math.min(opts.size - 1, Math.max(0, i));
  };

  const model: ListboxModel = {
    get size() {
      return opts.size;
    },
    get activeIndex() {
      return activeIndex;
    },
    get activeId() {
      return activeIndex < 0 ? "" : model.itemId(activeIndex);
    },
    itemId(index: number) {
      return `option-${index}`;
    },
    move(delta: number) {
      if (opts.size === 0) return;
      activeIndex = clamp(activeIndex + delta);
    },
    setActive(index: number) {
      if (opts.size === 0) return;
      activeIndex = clamp(index);
    },
    tabIndexFor(index: number) {
      return index === activeIndex ? 0 : -1;
    },
    ariaActiveDescendant() {
      return model.activeId;
    },
  };
  return model;
}

/** Alias matching the chapter catalog name. */
export const RovingTabindex = createListbox;

export const NAVS = [
  { how: "every option a tab stop", tabStops: true, homeEnd: false, page: 0 },
  { how: "roving tabindex, arrow keys", tabStops: false, homeEnd: false, page: 0 },
  { how: "roving, arrows plus Home and End", tabStops: false, homeEnd: true, page: 0 },
  { how: "roving, arrows, Home, End, Page Up and Page Down by 10", tabStops: false, homeEnd: true, page: 10 },
] as const;
export type Nav = (typeof NAVS)[number];

// Breadth-first search over key presses, starting with the Tab that enters the list.
export function reachCost(n: number, nav: Nav) {
  const dist: number[] = Array(n).fill(Infinity);
  dist[0] = 1;
  const queue = [0];
  for (const i of queue) {
    const next = [i - 1, i + 1];
    if (nav.homeEnd) next.push(0, n - 1);
    if (nav.page) next.push(Math.max(0, i - nav.page), Math.min(n - 1, i + nav.page));
    for (const j of next) {
      if (j < 0 || j >= n || dist[j] !== Infinity) continue;
      dist[j] = dist[i]! + 1;
      queue.push(j);
    }
  }
  const mean = dist.reduce((a, b) => a + b, 0) / n;
  return { meanKeys: Math.round(mean * 10) / 10, worstKeys: Math.max(...dist), passKeys: nav.tabStops ? n + 1 : 2 };
}
