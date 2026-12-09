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
