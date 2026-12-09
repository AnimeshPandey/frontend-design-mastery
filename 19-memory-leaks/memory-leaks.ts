/**
 * SpaNavigator model: mount/unmount pages and count retained listeners.
 */

export type Listener = () => void;

export type PageHooks = {
  onMount(api: {
    addListener(target: string, event: string, fn: Listener): void;
  }): void;
  onUnmount?: () => void;
};

export type SpaNavigator = {
  readonly listenerCount: number;
  readonly retainedNodes: number;
  navigate(pageId: string, hooks: PageHooks): void;
  dispose(): void;
};

export function createSpaNavigator(): SpaNavigator {
  const listeners = new Map<string, Listener[]>();
  let retainedNodes = 0;
  let currentCleanup: (() => void) | undefined;
  let disposed = false;

  const key = (target: string, event: string) => `${target}:${event}`;

  return {
    get listenerCount() {
      let n = 0;
      for (const list of listeners.values()) n += list.length;
      return n;
    },
    get retainedNodes() {
      return retainedNodes;
    },
    navigate(pageId: string, hooks: PageHooks) {
      if (disposed) return;
      currentCleanup?.();
      currentCleanup = undefined;

      const cleanups: Array<() => void> = [];
      let nodes = 1; // the page root

      hooks.onMount({
        addListener(target, event, fn) {
          const k = key(target, event);
          const list = listeners.get(k) ?? [];
          list.push(fn);
          listeners.set(k, list);
          cleanups.push(() => {
            const cur = listeners.get(k) ?? [];
            const i = cur.indexOf(fn);
            if (i >= 0) cur.splice(i, 1);
            if (cur.length === 0) listeners.delete(k);
            else listeners.set(k, cur);
          });
        },
      });

      retainedNodes += nodes;

      currentCleanup = () => {
        if (hooks.onUnmount) {
          hooks.onUnmount();
          for (const c of cleanups) c();
        }
        // Without onUnmount, listeners + node stay retained (the leak).
        if (hooks.onUnmount) {
          retainedNodes = Math.max(0, retainedNodes - nodes);
        }
        // Always clear the current page pointer.
      };

      void pageId;
    },
    dispose() {
      disposed = true;
      currentCleanup?.();
      currentCleanup = undefined;
    },
  };
}
