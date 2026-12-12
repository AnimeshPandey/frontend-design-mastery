import type { Clock } from "../../../lib/clock.js";
import type { Rng } from "../../../lib/rng.js";

export type Flags = { loading: boolean; error: boolean; success: boolean };
export type FetchEvent = "FETCH" | "RESOLVE" | "REJECT" | "CANCEL";
export const EVENTS: FetchEvent[] = ["FETCH", "RESOLVE", "REJECT", "CANCEL"];
export const noFlags: Flags = { loading: false, error: false, success: false };

// ponytail: handlers as commonly written: set your flag, clear only the obvious one
export function flagReducer(f: Flags, e: FetchEvent): Flags {
  switch (e) {
    case "FETCH":
      return { ...f, loading: true };
    case "RESOLVE":
      return { loading: false, error: false, success: true };
    case "REJECT":
      return { ...f, loading: false, error: true };
    case "CANCEL":
      return { ...f, loading: false };
  }
}

export const combo = (f: Flags) =>
  (["loading", "error", "success"] as const).filter((k) => f[k]).join("+") || "idle";
export const isImpossible = (f: Flags) => Number(f.loading) + Number(f.error) + Number(f.success) > 1;

export type MachineConfig<S extends string, E extends string> = {
  initial: S;
  states: Record<S, { on?: Partial<Record<E, S>> }>;
};

export function createMachine<S extends string, E extends string>(config: MachineConfig<S, E>) {
  return {
    initial: config.initial,
    handles: (s: S, e: E) => config.states[s].on?.[e] !== undefined,
    transition: (s: S, e: E): S => config.states[s].on?.[e] ?? s,
    reachable(events: E[]): S[] {
      const seen = new Set<S>([config.initial]);
      const queue = [config.initial];
      while (queue.length > 0) {
        const s = queue.shift()!;
        for (const e of events) {
          const next = config.states[s].on?.[e];
          if (next !== undefined && !seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      return [...seen];
    },
  };
}

export type FetchState = "idle" | "loading" | "success" | "failure";
export const fetchMachine = createMachine<FetchState, FetchEvent>({
  initial: "idle",
  states: {
    idle: { on: { FETCH: "loading" } },
    loading: { on: { RESOLVE: "success", REJECT: "failure", CANCEL: "idle" } },
    success: { on: { FETCH: "loading" } },
    failure: { on: { FETCH: "loading" } },
  },
});

export const flagsOf = (s: FetchState): Flags => ({
  loading: s === "loading",
  error: s === "failure",
  success: s === "success",
});

/** Events a real button sees: double clicks, cancels, and responses that arrive after them. */
export function script(rng: Rng, steps: number): FetchEvent[] {
  const out: FetchEvent[] = [];
  let inFlight = false;
  let late = 0;
  while (out.length < steps) {
    if (late > 0 && rng.next() < 0.1) {
      late--;
      out.push(rng.next() < 0.6 ? "RESOLVE" : "REJECT");
    } else if (!inFlight) {
      inFlight = true;
      out.push("FETCH");
    } else {
      const r = rng.next();
      const e: FetchEvent = r < 0.5 ? "RESOLVE" : r < 0.7 ? "REJECT" : r < 0.85 ? "CANCEL" : "FETCH";
      if (e === "CANCEL" || e === "FETCH") late++;
      if (e !== "FETCH") inFlight = false;
      out.push(e);
    }
  }
  return out;
}

export type ExploreReport = { impossibleCombos: string[]; impossibleSteps: number; lateApplied: number };

export function explore(events: FetchEvent[]): { flags: ExploreReport; machine: ExploreReport & { ignored: number } } {
  let f = noFlags;
  let s = fetchMachine.initial;
  const flagCombos = new Set<string>();
  const machineCombos = new Set<string>();
  const flags: ExploreReport = { impossibleCombos: [], impossibleSteps: 0, lateApplied: 0 };
  const machine = { impossibleCombos: [] as string[], impossibleSteps: 0, lateApplied: 0, ignored: 0 };
  for (const e of events) {
    const late = e !== "FETCH" && !f.loading;
    const next = flagReducer(f, e);
    if (late && combo(next) !== combo(f)) flags.lateApplied++;
    f = next;
    if (isImpossible(f)) {
      flags.impossibleSteps++;
      flagCombos.add(combo(f));
    }
    if (!fetchMachine.handles(s, e)) machine.ignored++;
    const nextState = fetchMachine.transition(s, e);
    if (e !== "FETCH" && s !== "loading" && nextState !== s) machine.lateApplied++;
    s = nextState;
    if (isImpossible(flagsOf(s))) {
      machine.impossibleSteps++;
      machineCombos.add(combo(flagsOf(s)));
    }
  }
  flags.impossibleCombos = [...flagCombos].sort();
  machine.impossibleCombos = [...machineCombos].sort();
  return { flags, machine };
}

type ChartNode = {
  on?: Record<string, string>;
  initial?: string;
  history?: boolean;
  states?: Record<string, ChartNode>;
};

export function createHierarchicalMachine(config: { initial: string; states: Record<string, ChartNode> }) {
  const root: ChartNode = { states: config.states };
  const memory = new Map<string, string>();
  const nodeAt = (path: string[]) => path.reduce<ChartNode>((n, k) => n.states![k]!, root);
  const enter = (target: string): string => {
    const path = target.split(".");
    const node = nodeAt(path);
    if (!node.states) return target;
    const child = (node.history && memory.get(target)) || node.initial!;
    return enter(`${target}.${child}`);
  };
  let value = enter(config.initial);
  return {
    value: () => value,
    send(event: string): string {
      const path = value.split(".");
      for (let depth = path.length; depth > 0; depth--) {
        const target = nodeAt(path.slice(0, depth)).on?.[event];
        if (target === undefined) continue;
        for (let i = 1; i < path.length; i++) {
          const prefix = path.slice(0, i);
          if (nodeAt(prefix).history) memory.set(prefix.join("."), path[i]!);
        }
        value = enter(target);
        break;
      }
      return value;
    },
  };
}

type TimedNode = { on?: Record<string, string>; after?: Record<number, string> };

export function createTimedMachine(config: { initial: string; states: Record<string, TimedNode> }, clock: Clock) {
  let value = config.initial;
  const timers = new Set<number>();
  const go = (target: string) => {
    for (const id of timers) clock.clearTimeout(id);
    timers.clear();
    value = target;
    for (const [ms, next] of Object.entries(config.states[target]!.after ?? {})) {
      const id = clock.setTimeout(() => {
        timers.delete(id);
        go(next);
      }, Number(ms));
      timers.add(id);
    }
  };
  go(config.initial);
  return {
    value: () => value,
    pendingTimers: () => timers.size,
    send(event: string): string {
      const target = config.states[value]!.on?.[event];
      if (target !== undefined) go(target);
      return value;
    },
  };
}
