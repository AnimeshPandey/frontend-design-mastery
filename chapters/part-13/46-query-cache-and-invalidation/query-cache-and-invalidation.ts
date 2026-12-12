import type { Rng } from "../../../lib/rng.js";

export type Todo = { id: string; title: string; done: boolean; project: string };
export type Db = { todos: Todo[]; nextId: number };
export type Mutation =
  | { type: "rename"; id: string; title: string }
  | { type: "toggle"; id: string }
  | { type: "add"; project: string }
  | { type: "move"; id: string; to: string }
  | { type: "remove"; id: string };

export const PROJECTS = ["p1", "p2", "p3"];

export function seedDb(): Db {
  const todos = Array.from({ length: 9 }, (_, i) => ({
    id: `t${i + 1}`,
    title: `task ${i + 1}`,
    done: false,
    project: PROJECTS[i % 3]!,
  }));
  return { todos, nextId: 10 };
}

export function applyMutation(db: Db, m: Mutation): Db {
  const todos = db.todos;
  switch (m.type) {
    case "rename":
      return { ...db, todos: todos.map((t) => (t.id === m.id ? { ...t, title: m.title } : t)) };
    case "toggle":
      return { ...db, todos: todos.map((t) => (t.id === m.id ? { ...t, done: !t.done } : t)) };
    case "add":
      return { todos: [...todos, { id: `t${db.nextId}`, title: "new", done: false, project: m.project }], nextId: db.nextId + 1 };
    case "move":
      return { ...db, todos: todos.map((t) => (t.id === m.id ? { ...t, project: m.to } : t)) };
    case "remove":
      return { ...db, todos: todos.filter((t) => t.id !== m.id) };
  }
}

export type Query = { key: string; run(db: Db): unknown; tags(data: unknown): string[] };

const ids = (data: unknown) => (data as Todo[]).map((t) => `todo:${t.id}`);

export const SCREENS: Query[] = [
  ...PROJECTS.map((p) => ({
    key: `list:${p}`,
    run: (db: Db) => db.todos.filter((t) => t.project === p),
    tags: (d: unknown) => [`list:${p}`, ...ids(d)],
  })),
  ...["t1", "t2", "t3", "t4", "t5", "t6"].map((id) => ({
    key: `todo:${id}`,
    run: (db: Db) => db.todos.find((t) => t.id === id) ?? null,
    tags: () => [`todo:${id}`],
  })),
  {
    key: "stats",
    run: (db: Db) => Object.fromEntries(PROJECTS.map((p) => [p, db.todos.filter((t) => t.project === p && !t.done).length])),
    tags: () => ["stats"],
  },
  { key: "search:all", run: (db: Db) => db.todos.map((t) => t.title), tags: () => ["list:all", "titles"] },
  { key: "count", run: (db: Db) => db.todos.length, tags: () => ["list:all"] },
];

export function invalidates(m: Mutation, before: Db): string[] {
  switch (m.type) {
    case "rename":
      return [`todo:${m.id}`, "titles"];
    case "toggle":
      return [`todo:${m.id}`, "stats"];
    case "add":
      return [`list:${m.project}`, "list:all", "stats"];
    case "move":
      return [`todo:${m.id}`, `list:${m.to}`, "stats"];
    case "remove":
      return before.todos.some((t) => t.id === m.id) ? [`todo:${m.id}`, "list:all", "stats"] : [];
  }
}

export type Strategy = "none" | "tags" | "everything";
type Entry = { data: unknown; tags: string[] };

export function runCache(mutations: Mutation[], strategy: Strategy) {
  let db = seedDb();
  const cache = new Map<string, Entry>();
  let requests = 0;
  const fetch = (q: Query) => {
    requests++;
    const data = q.run(db);
    cache.set(q.key, { data, tags: q.tags(data) });
  };
  SCREENS.forEach(fetch);
  const initial = requests;
  let staleReads = 0;
  for (const m of mutations) {
    const tags = invalidates(m, db);
    db = applyMutation(db, m);
    for (const q of SCREENS) {
      const hit = strategy === "everything" || (strategy === "tags" && cache.get(q.key)!.tags.some((t) => tags.includes(t)));
      if (hit) fetch(q);
    }
    staleReads += staleScreens(cache, db).length;
  }
  return { refetches: requests - initial, staleReads, staleAtEnd: staleScreens(cache, db) };
}

export function staleScreens(cache: Map<string, Entry>, db: Db): string[] {
  return SCREENS.filter((q) => JSON.stringify(cache.get(q.key)!.data) !== JSON.stringify(q.run(db))).map((q) => q.key);
}

export function script(rng: Rng, length: number): Mutation[] {
  let db = seedDb();
  const out: Mutation[] = [];
  for (let n = 0; n < length; n++) {
    const pick = () => db.todos[rng.int(0, db.todos.length - 1)]!.id;
    const roll = rng.int(0, 9);
    const m: Mutation =
      db.todos.length < 3 || roll < 2
        ? { type: "add", project: PROJECTS[rng.int(0, 2)]! }
        : roll < 4
          ? { type: "rename", id: pick(), title: `edit ${n}` }
          : roll < 7
            ? { type: "toggle", id: pick() }
            : roll < 9
              ? { type: "move", id: pick(), to: PROJECTS[rng.int(0, 2)]! }
              : { type: "remove", id: pick() };
    out.push(m);
    db = applyMutation(db, m);
  }
  return out;
}

export function createQueryClient(fetcher: (key: string) => Promise<unknown>) {
  const inFlight = new Map<string, Promise<unknown>>();
  let requests = 0;
  return {
    requests: () => requests,
    query(key: string): Promise<unknown> {
      const pending = inFlight.get(key);
      if (pending) return pending;
      requests++;
      const p = fetcher(key).finally(() => inFlight.delete(key));
      inFlight.set(key, p);
      return p;
    },
  };
}

export function replaceEqualDeep<T>(prev: unknown, next: T): T {
  if (Object.is(prev, next)) return prev as T;
  const bothArrays = Array.isArray(prev) && Array.isArray(next);
  const bothObjects =
    !Array.isArray(prev) && !Array.isArray(next) && typeof prev === "object" && typeof next === "object" && prev && next;
  if (!bothArrays && !bothObjects) return next;
  const p = prev as Record<string, unknown>;
  const n = next as Record<string, unknown>;
  const keys = Object.keys(n);
  const out: Record<string, unknown> = bothArrays ? [] as never : {};
  let same = keys.length === Object.keys(p).length;
  for (const k of keys) {
    out[k] = replaceEqualDeep(p[k], n[k]);
    if (out[k] !== p[k]) same = false;
  }
  return (same ? prev : out) as T;
}

export function createInfiniteQuery<T>(fetchPage: (cursor: number) => { items: T[]; next: number | null }) {
  let pages: { items: T[]; next: number | null }[] = [];
  const load = (cursor: number) => pages.push(fetchPage(cursor));
  return {
    items: () => pages.flatMap((p) => p.items),
    fetchNext() {
      const last = pages.at(-1);
      if (!last) load(0);
      else if (last.next !== null) load(last.next);
    },
    invalidate() {
      const count = pages.length;
      pages = [];
      for (let i = 0; i < count; i++) {
        const cursor = i === 0 ? 0 : pages.at(-1)!.next;
        if (cursor === null) break;
        load(cursor);
      }
    },
  };
}
