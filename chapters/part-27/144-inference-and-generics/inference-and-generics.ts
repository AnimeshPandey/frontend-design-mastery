/**
 * The same five helpers, typed twice. The `loose` version is what a hurried
 * codebase ends up with. The other version lets inference carry the types from
 * the call site, so the caller writes no annotations beyond the event map and still gets checked.
 *
 * No imports: the demo hands this file to the compiler on its own.
 */

/* 1. Read one property from every row. */
export function loosePluck(rows: any[], key: string): any[] {
  return rows.map((row) => row[key]);
}

export function pluck<T, K extends keyof T>(rows: readonly T[], key: K): T[K][] {
  return rows.map((row) => row[key]);
}

/* 2. A typed event bus: the event map is written once, and every call is checked against it. */
type Handler<P> = (payload: P) => void;

export function createLooseEmitter() {
  const handlers = new Map<string, Set<Handler<any>>>();
  return {
    on(name: string, handler: Handler<any>): () => void {
      const set = handlers.get(name) ?? new Set<Handler<any>>();
      handlers.set(name, set.add(handler));
      return () => void set.delete(handler);
    },
    emit(name: string, payload: any): void {
      handlers.get(name)?.forEach((handler) => handler(payload));
    },
  };
}

export function createEmitter<Events extends Record<string, unknown>>() {
  const loose = createLooseEmitter();
  return {
    on<K extends keyof Events & string>(name: K, handler: Handler<Events[K]>): () => void {
      return loose.on(name, handler);
    },
    emit<K extends keyof Events & string>(name: K, payload: Events[K]): void {
      loose.emit(name, payload);
    },
  };
}

/* 3. A sort control: the fallback must be one of the options. */
export function looseSelect<V extends string>(options: readonly V[], fallback: V) {
  return {
    options,
    read(raw: string | null): V {
      return options.find((option) => option === raw) ?? fallback;
    },
  };
}

/** `NoInfer` (TypeScript 5.4) stops the fallback from widening `V`, so only `options` decide it. */
export function createSelect<V extends string>(options: readonly V[], fallback: NoInfer<V>) {
  return looseSelect<V>(options, fallback);
}

/* 4. A route table that keeps its literal paths. */
export function looseRoutes(paths: readonly string[]) {
  return { paths, to: (path: string) => path };
}

/** A `const` type parameter (TypeScript 5.0) infers `readonly ["/", "/settings"]` instead of `string[]`. */
export function createRoutes<const P extends readonly string[]>(paths: P) {
  return { paths, to: (path: P[number]) => path };
}

/* 5. Theme tokens: an annotation forgets the keys, `satisfies` checks the values and keeps the keys. */
export const annotatedTheme: Record<string, string> = { primary: "#1f4fcc", danger: "#b8390e" };

export const theme = { primary: "#1f4fcc", danger: "#b8390e" } satisfies Record<string, string>;

/* Challenge 1: group rows by a key. `Partial` says a group may be absent. */
export function groupBy<T, K extends PropertyKey>(rows: readonly T[], keyOf: (row: T) => K): Partial<Record<K, T[]>> {
  const groups: Partial<Record<K, T[]>> = {};
  for (const row of rows) (groups[keyOf(row)] ??= []).push(row);
  return groups;
}

/* Challenge 2: a store whose keys and values are checked. */
export function createStore<S extends object>(initial: S) {
  let state = { ...initial };
  return {
    get<K extends keyof S>(key: K): S[K] {
      return state[key];
    },
    set<K extends keyof S>(key: K, value: S[K]): void {
      state = { ...state, [key]: value };
    },
  };
}
