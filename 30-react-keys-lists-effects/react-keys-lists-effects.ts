/**
 * React keys / lists / effects MODEL (no react package).
 * Bad index keys swap state; effect cleanup prevents listener growth.
 */

export type Row = { id: string; label: string };

export type ListState = {
  /** Per-mounted-slot local state (e.g. draft text). */
  slotState: string[];
  /** What the user sees as row id → slot state after reconcile. */
  stateByRowId: Record<string, string>;
  swaps: number;
};

export type EffectHandle = {
  /** Run effects for current deps; returns cleanup count invoked. */
  run(deps: unknown[]): { cleanups: number; listeners: number };
  listenerCount(): number;
  /** Force unmount all. */
  unmount(): number;
};

/** Reconcile list with index keys (bad) or stable id keys (good). */
export function reconcileList(
  prev: Row[],
  next: Row[],
  prevSlotState: string[],
  mode: "index" | "stable",
): ListState {
  const slotState: string[] = [];
  const stateByRowId: Record<string, string> = {};
  let swaps = 0;

  if (mode === "index") {
    // Index keys: state sticks to position, not identity.
    for (let i = 0; i < next.length; i++) {
      const carried = prevSlotState[i] ?? "";
      slotState[i] = carried;
      stateByRowId[next[i]!.id] = carried;
      if (prev[i] && prev[i]!.id !== next[i]!.id && carried !== "") {
        swaps++;
      }
    }
  } else {
    // Stable keys: map state by id.
    const prevById = new Map(prev.map((r, i) => [r.id, prevSlotState[i] ?? ""]));
    for (let i = 0; i < next.length; i++) {
      const id = next[i]!.id;
      const carried = prevById.get(id) ?? "";
      slotState[i] = carried;
      stateByRowId[id] = carried;
    }
  }

  return { slotState, stateByRowId, swaps };
}

export function createEffectModel(): EffectHandle {
  let listeners = 0;
  let lastDeps: unknown[] | null = null;
  let cleanup: (() => void) | null = null;

  return {
    run(deps) {
      let cleanups = 0;
      const changed =
        lastDeps === null ||
        lastDeps.length !== deps.length ||
        deps.some((d, i) => d !== lastDeps![i]);
      if (!changed) return { cleanups: 0, listeners };
      if (cleanup) {
        cleanup();
        cleanups++;
        cleanup = null;
      }
      listeners++;
      cleanup = () => {
        listeners = Math.max(0, listeners - 1);
      };
      lastDeps = deps.slice();
      return { cleanups, listeners };
    },
    listenerCount: () => listeners,
    unmount() {
      if (!cleanup) return 0;
      cleanup();
      cleanup = null;
      lastDeps = null;
      return 1;
    },
  };
}

/** Missing cleanup: each "run" adds a listener forever. */
export function createLeakyEffectModel(): EffectHandle {
  let listeners = 0;
  return {
    run() {
      listeners++;
      return { cleanups: 0, listeners };
    },
    listenerCount: () => listeners,
    unmount: () => 0,
  };
}

export function checkExhaustiveDeps(opts: { bodyRefs: string[]; depArray: string[]; stable?: string[] }): string[] {
  const deps = new Set(opts.depArray);
  const stable = new Set(opts.stable ?? []);
  return [...new Set(opts.bodyRefs)].filter((r) => !deps.has(r) && !stable.has(r));
}

export function createPhaseModel() {
  const layout: string[] = [];
  const passive: string[] = [];
  return {
    scheduleLayout(label: string) {
      layout.push(label);
    },
    scheduleEffect(label: string) {
      passive.push(label);
    },
    flush(): string[] {
      return [...layout.splice(0), ...passive.splice(0)];
    },
  };
}
