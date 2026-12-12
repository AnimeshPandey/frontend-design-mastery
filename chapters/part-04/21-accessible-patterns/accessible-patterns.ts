/**
 * FocusTrap + LiveRegion — modal focus cycle and polite announcements.
 */

import type { Rng } from "../../../lib/rng.js";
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

// Notifications arrive in bursts: a burst about every minute, a few messages each, under a second apart.
export function burstyEvents(rng: Rng, minutes: number): number[] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  const out: number[] = [];
  for (let t = exp(60_000); t < minutes * 60_000; t += exp(60_000)) {
    let at = t;
    for (let n = 1 + Math.floor(exp(4)); n > 0; n--) out.push(Math.round((at += exp(400))));
  }
  return out.sort((a, b) => a - b);
}

export const MESSAGE_MS = 1800;
export const COUNT_MS = 1200;
export const QUIET_MS = 1000;

export const ANNOUNCERS = [
  { how: "announce every event", kind: "every" },
  { how: "replace the region's text on each event", kind: "replace" },
  { how: "after 1 s of quiet, announce a count", kind: "count" },
  { how: "announce the first, then a count of the rest", kind: "first" },
] as const;
export type Announcer = (typeof ANNOUNCERS)[number];

// One speech channel: an utterance waits until the previous one has finished.
export function announceRun(events: number[], a: Announcer) {
  const delays: number[] = [];
  let free = 0;
  let utterances = 0;
  let speechMs = 0;
  let lost = 0;
  const speak = (at: number, dur: number, covers: number[]) => {
    const start = Math.max(at, free);
    for (const i of covers) delays.push(start - events[i]!);
    free = start + dur;
    utterances++;
    speechMs += dur;
  };
  if (a.kind === "replace") {
    let pending: number | null = null;
    const flush = (until: number) => {
      if (pending !== null && Math.max(free, events[pending]!) <= until) {
        speak(events[pending]!, MESSAGE_MS, [pending]);
        pending = null;
      }
    };
    events.forEach((t, i) => {
      flush(t);
      if (pending !== null) lost++;
      pending = i;
      flush(t);
    });
    flush(Infinity);
  } else if (a.kind === "every") events.forEach((t, i) => speak(t, MESSAGE_MS, [i]));
  else {
    let batch: number[] = [];
    const close = () => {
      const last = events[batch[batch.length - 1]!]!;
      const rest = a.kind === "first" ? batch.slice(1) : batch;
      if (rest.length) speak(last + QUIET_MS, COUNT_MS, rest);
      batch = [];
    };
    events.forEach((t, i) => {
      if (batch.length && t - events[batch[batch.length - 1]!]! >= QUIET_MS) close();
      if (!batch.length && a.kind === "first") speak(t, MESSAGE_MS, [i]);
      batch.push(i);
    });
    if (batch.length) close();
  }
  const meanDelayMs = Math.round(delays.reduce((x, y) => x + y, 0) / delays.length);
  return { utterances, speechS: speechMs / 1000, meanDelayMs, lost };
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
