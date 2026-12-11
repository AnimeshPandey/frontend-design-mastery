/**
 * FocusTrap + LiveRegion — modal focus cycle and polite announcements.
 */

export type FocusTrap = {
  readonly active: boolean;
  readonly focusId: string | null;
  open(containerIds: string[], openerId: string): void;
  tab(shiftKey?: boolean): void;
  close(): string | null;
};

export function createFocusTrap(): FocusTrap {
  let active = false;
  let ids: string[] = [];
  let index = 0;
  let openerId: string | null = null;
  let focusId: string | null = null;

  return {
    get active() {
      return active;
    },
    get focusId() {
      return focusId;
    },
    open(containerIds: string[], opener: string) {
      if (containerIds.length === 0) {
        throw new Error("FocusTrap requires at least one focusable id");
      }
      ids = [...containerIds];
      openerId = opener;
      index = 0;
      focusId = ids[0]!;
      active = true;
    },
    tab(shiftKey = false) {
      if (!active || ids.length === 0) return;
      if (shiftKey) {
        index = (index - 1 + ids.length) % ids.length;
      } else {
        index = (index + 1) % ids.length;
      }
      focusId = ids[index]!;
    },
    close() {
      if (!active) return null;
      active = false;
      focusId = openerId;
      const restored = openerId;
      openerId = null;
      ids = [];
      return restored;
    },
  };
}

export type LiveRegion = {
  readonly politeness: "polite" | "assertive";
  readonly log: ReadonlyArray<string>;
  announce(message: string): void;
  clear(): void;
};

export function createLiveRegion(
  politeness: "polite" | "assertive" = "polite",
): LiveRegion {
  const log: string[] = [];
  return {
    politeness,
    get log() {
      return log;
    },
    announce(message: string) {
      if (!message) return;
      log.push(message);
    },
    clear() {
      log.length = 0;
    },
  };
}

export function createNestedFocusTrap() {
  const stack: { ids: string[]; index: number; opener: string }[] = [];
  let restored: string | null = null;
  const top = () => stack.at(-1);
  const open = (ids: string[], opener: string) => {
    if (ids.length === 0) throw new Error("FocusTrap requires at least one focusable id");
    stack.push({ ids: [...ids], index: 0, opener });
  };
  return {
    get focusId(): string | null {
      const t = top();
      return t ? t.ids[t.index]! : restored;
    },
    get depth() {
      return stack.length;
    },
    open,
    openNested(ids: string[], opener: string) {
      if (stack.length === 0) throw new Error("open an outer trap first");
      open(ids, opener);
    },
    tab(shiftKey = false) {
      const t = top();
      if (!t) return;
      t.index = (t.index + (shiftKey ? t.ids.length - 1 : 1)) % t.ids.length;
    },
    closeNested(): string | null {
      const closed = stack.pop();
      if (!closed) return null;
      const outer = top();
      if (outer) {
        const i = outer.ids.indexOf(closed.opener);
        if (i >= 0) outer.index = i;
      } else restored = closed.opener;
      return closed.opener;
    },
  };
}

export function createQueuedLiveRegion() {
  let visible: string[] = [];
  return {
    get visible(): readonly string[] {
      return visible;
    },
    announce(message: string, politeness: "polite" | "assertive" = "polite") {
      if (!message) return;
      visible = politeness === "assertive" ? [message] : [...visible, message];
    },
    clear() {
      visible = [];
    },
  };
}
