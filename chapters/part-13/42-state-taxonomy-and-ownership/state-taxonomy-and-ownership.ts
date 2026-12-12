import type { Rng } from "../../../lib/rng.js";

export type Item = { id: number; title: string; done: boolean };
export type Filter = "all" | "open" | "done";
export type Action =
  | { type: "add"; title: string }
  | { type: "toggle"; id: number }
  | { type: "rename"; id: number; title: string }
  | { type: "remove"; id: number }
  | { type: "filter"; filter: Filter }
  | { type: "select"; id: number | null };

export type OwnedState = { items: Item[]; filter: Filter; selectedId: number | null; nextId: number };
export type View = { count: number; openCount: number; visible: Item[]; selected: Item | null };
export type DuplicatedState = OwnedState & { copies: View };

export const initialState: OwnedState = { items: [], filter: "all", selectedId: null, nextId: 1 };

export function reduce(s: OwnedState, a: Action): OwnedState {
  switch (a.type) {
    case "add":
      return { ...s, items: [...s.items, { id: s.nextId, title: a.title, done: false }], nextId: s.nextId + 1 };
    case "toggle":
      return { ...s, items: s.items.map((i) => (i.id === a.id ? { ...i, done: !i.done } : i)) };
    case "rename":
      return { ...s, items: s.items.map((i) => (i.id === a.id ? { ...i, title: a.title } : i)) };
    case "remove":
      return {
        ...s,
        items: s.items.filter((i) => i.id !== a.id),
        selectedId: s.selectedId === a.id ? null : s.selectedId,
      };
    case "filter":
      return { ...s, filter: a.filter };
    case "select":
      return { ...s, selectedId: a.id };
  }
}

const matches = (f: Filter, i: Item) => f === "all" || (f === "done") === i.done;

export function derive(s: OwnedState): View {
  return {
    count: s.items.length,
    openCount: s.items.filter((i) => !i.done).length,
    visible: s.items.filter((i) => matches(s.filter, i)),
    selected: s.items.find((i) => i.id === s.selectedId) ?? null,
  };
}

// ponytail: handlers update only the copies their author remembered
export function reduceDuplicated(s: DuplicatedState, a: Action): DuplicatedState {
  const owned = reduce(s, a);
  const c = s.copies;
  switch (a.type) {
    case "add": {
      const added = owned.items.at(-1)!;
      const visible = matches(s.filter, added) ? [...c.visible, added] : c.visible;
      return { ...owned, copies: { ...c, count: c.count + 1, openCount: c.openCount + 1, visible } };
    }
    case "toggle": {
      const item = owned.items.find((i) => i.id === a.id);
      if (!item) return { ...owned, copies: c };
      return {
        ...owned,
        copies: {
          ...c,
          openCount: c.openCount + (item.done ? -1 : 1),
          visible: c.visible.map((i) => (i.id === a.id ? item : i)),
        },
      };
    }
    case "rename":
      return { ...owned, copies: { ...c, visible: c.visible.map((i) => (i.id === a.id ? { ...i, title: a.title } : i)) } };
    case "remove": {
      const existed = s.items.some((i) => i.id === a.id);
      return {
        ...owned,
        copies: { ...c, count: c.count - (existed ? 1 : 0), visible: c.visible.filter((i) => i.id !== a.id) },
      };
    }
    case "filter":
      return { ...owned, copies: { ...c, visible: owned.items.filter((i) => matches(a.filter, i)) } };
    case "select":
      return { ...owned, copies: { ...c, selected: owned.items.find((i) => i.id === a.id) ?? null } };
  }
}

export function staleFields(view: View, truth: View): (keyof View)[] {
  return (Object.keys(truth) as (keyof View)[]).filter((k) => JSON.stringify(view[k]) !== JSON.stringify(truth[k]));
}

export type RunReport = {
  actions: number;
  desyncs: number;
  staleActions: number;
  byField: Record<keyof View, number>;
};

export function runDuplicated(actions: Action[]): RunReport & { final: DuplicatedState } {
  let s: DuplicatedState = { ...initialState, copies: derive(initialState) };
  const byField: Record<keyof View, number> = { count: 0, openCount: 0, visible: 0, selected: 0 };
  let staleActions = 0;
  let wasStale = new Set<keyof View>();
  for (const a of actions) {
    s = reduceDuplicated(s, a);
    const stale = new Set(staleFields(s.copies, derive(s)));
    if (stale.size > 0) staleActions++;
    for (const k of stale) if (!wasStale.has(k)) byField[k]++;
    wasStale = stale;
  }
  const desyncs = Object.values(byField).reduce((x, y) => x + y, 0);
  return { actions: actions.length, desyncs, staleActions, byField, final: s };
}

export function runOwned(actions: Action[]): RunReport & { final: OwnedState } {
  const s = actions.reduce(reduce, initialState);
  const byField = { count: 0, openCount: 0, visible: 0, selected: 0 };
  return { actions: actions.length, desyncs: 0, staleActions: 0, byField, final: s };
}

export function script(rng: Rng, length: number): Action[] {
  const filters: Filter[] = ["all", "open", "done"];
  const out: Action[] = [];
  const alive: number[] = [];
  let nextId = 1;
  for (let n = 0; n < length; n++) {
    const id = alive[rng.int(0, alive.length - 1)]!;
    const roll = rng.int(0, 9);
    if (roll < 3 || alive.length === 0) {
      alive.push(nextId);
      out.push({ type: "add", title: `task ${nextId++}` });
    } else if (roll < 5) out.push({ type: "toggle", id });
    else if (roll < 6) out.push({ type: "rename", id, title: `renamed ${n}` });
    else if (roll < 7) {
      alive.splice(alive.indexOf(id), 1);
      out.push({ type: "remove", id });
    }
    else if (roll < 8) out.push({ type: "filter", filter: filters[rng.int(0, 2)]! });
    else out.push({ type: "select", id });
  }
  return out;
}

export type StateTraits = {
  derivable?: boolean;
  fromServer?: boolean;
  shareableInLink?: boolean;
  unsavedUserInput?: boolean;
  usedAcrossRoutes?: boolean;
};
export type StateKind = "derived" | "server cache" | "URL" | "form draft" | "global client" | "local UI";

export function classifyState(t: StateTraits): StateKind {
  if (t.derivable) return "derived";
  if (t.fromServer) return "server cache";
  if (t.shareableInLink) return "URL";
  if (t.unsavedUserInput) return "form draft";
  if (t.usedAcrossRoutes) return "global client";
  return "local UI";
}

export const OWNER: Record<StateKind, string> = {
  derived: "nobody: compute it in a selector",
  "server cache": "query cache (chapter 09)",
  URL: "router (chapter 25)",
  "form draft": "the form until submit",
  "global client": "one app store",
  "local UI": "the component that renders it",
};

export function createSelector<S, R>(
  inputs: Array<(s: S) => unknown>,
  combine: (...args: never[]) => R,
): ((s: S) => R) & { recomputations(): number } {
  let last: unknown[] | null = null;
  let value!: R;
  let count = 0;
  const select = (s: S) => {
    const args = inputs.map((f) => f(s));
    if (!last || args.some((a, i) => !Object.is(a, last![i]))) {
      last = args;
      value = (combine as (...a: unknown[]) => R)(...args);
      count++;
    }
    return value;
  };
  return Object.assign(select, { recomputations: () => count });
}

export type ModuleDecl = { name: string; owns: string[]; writes: string[] };
export type Violation = { key: string; kind: "multiple owners" | "non-owner write" | "unowned"; modules: string[] };

export function checkOwnership(modules: ModuleDecl[]): Violation[] {
  const owners = new Map<string, string[]>();
  const writers = new Map<string, string[]>();
  for (const m of modules) {
    for (const k of m.owns) owners.set(k, [...(owners.get(k) ?? []), m.name]);
    for (const k of m.writes) writers.set(k, [...(writers.get(k) ?? []), m.name]);
  }
  const out: Violation[] = [];
  for (const key of [...new Set([...owners.keys(), ...writers.keys()])].sort()) {
    const own = owners.get(key) ?? [];
    const write = writers.get(key) ?? [];
    if (own.length > 1) out.push({ key, kind: "multiple owners", modules: own });
    else if (own.length === 0) out.push({ key, kind: "unowned", modules: write });
    else {
      const strangers = write.filter((w) => !own.includes(w));
      if (strangers.length > 0) out.push({ key, kind: "non-owner write", modules: strangers });
    }
  }
  return out;
}
