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
