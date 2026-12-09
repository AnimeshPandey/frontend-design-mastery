/**
 * Design 04 — Notifications: debounce coalesce (01) + abort (08) + optimistic (10) + live region (21).
 */
import { debounce } from "../../01-debounce-throttle/debounce-throttle.js";
import { OptimisticQueue } from "../../10-optimistic-ui/optimistic-ui.js";
import { createLiveRegion } from "../../21-accessible-patterns/accessible-patterns.js";
import type { Clock } from "../../lib/clock.js";
import { realClock } from "../../lib/clock.js";

export type Notif = { id: string; text: string; read: boolean };

export type NotificationsApp = {
  push(event: { id: string; text: string }): void;
  flush(): void;
  markRead(id: string): void;
  confirmRead(id: string): void;
  failRead(id: string): void;
  toggleReadRapid(id: string, times: number): void;
  readonly visible: ReadonlyArray<Notif>;
  readonly uiUpdates: number;
  readonly abortedToggles: number;
  readonly announcements: number;
};

export function createNotificationsApp(opts: {
  coalesceMs: number;
  clock?: Clock;
}): NotificationsApp {
  const clock = opts.clock ?? realClock();
  const live = createLiveRegion("polite");
  const store = new Map<string, Notif>();
  const optimistic = new OptimisticQueue<{ read: Record<string, boolean> }>({
    read: {},
  });
  let uiUpdates = 0;
  let abortedToggles = 0;
  let pendingBatch: Array<{ id: string; text: string }> = [];
  let toggleGen = 0;

  const materialize = (): Notif[] =>
    [...store.values()].map((n) => ({
      ...n,
      read: optimistic.getState().read[n.id] ?? n.read,
    }));

  const paint = () => {
    uiUpdates++;
    const unread = materialize().filter((n) => !n.read).length;
    live.announce(`${unread} unread notifications`);
  };

  const flushBatch = () => {
    if (pendingBatch.length === 0) return;
    // coalesce by id — last text wins
    const merged = new Map<string, { id: string; text: string }>();
    for (const e of pendingBatch) merged.set(e.id, e);
    pendingBatch = [];
    for (const e of merged.values()) {
      store.set(e.id, { id: e.id, text: e.text, read: false });
    }
    paint();
  };

  const debouncedFlush = debounce(() => flushBatch(), opts.coalesceMs, clock);

  return {
    push(event) {
      pendingBatch.push(event);
      debouncedFlush();
    },
    flush() {
      debouncedFlush.flush();
    },
    markRead(id) {
      const cur = optimistic.getState();
      optimistic.apply(`read-${id}`, {
        read: { ...cur.read, [id]: true },
      });
      paint();
    },
    confirmRead(id) {
      optimistic.confirm(`read-${id}`);
      const n = store.get(id);
      if (n) store.set(id, { ...n, read: true });
    },
    failRead(id) {
      optimistic.rollback(`read-${id}`);
      paint();
    },
    toggleReadRapid(id, times) {
      let localGen = 0;
      for (let i = 0; i < times; i++) {
        const gen = ++toggleGen;
        localGen = gen;
        // simulate in-flight toggle superseded
        if (i < times - 1) abortedToggles++;
        else if (gen === toggleGen) {
          const cur = optimistic.getState();
          const next = !(cur.read[id] ?? store.get(id)?.read ?? false);
          const opId = `tog-${id}-${gen}`;
          try {
            optimistic.apply(opId, {
              read: { ...cur.read, [id]: next },
            });
            optimistic.confirm(opId);
          } catch {
            abortedToggles++;
          }
        }
      }
      void localGen;
      paint();
    },
    get visible() {
      return materialize();
    },
    get uiUpdates() {
      return uiUpdates;
    },
    get abortedToggles() {
      return abortedToggles;
    },
    get announcements() {
      return live.log.length;
    },
  };
}
