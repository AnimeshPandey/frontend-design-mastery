/**
 * Cursor-based infinite scroll with a loading lock so rapid sentinel
 * intersections cannot duplicate pages.
 */

import type { Rng } from "../../../lib/rng.js";
export type PageResult<T> = {
  pageKey: string;
  items: T[];
  nextCursor: string | null;
};

export type FetchPage<T> = (cursor: string | null) => Promise<PageResult<T>>;

export type InfiniteScrollModel<T> = {
  items: ReadonlyArray<T>;
  pageKeys: ReadonlyArray<string>;
  cursor: string | null;
  loading: boolean;
  done: boolean;
  loadMore(): Promise<boolean>;
};

export function createInfiniteScroll<T>(
  fetchPage: FetchPage<T>,
): InfiniteScrollModel<T> {
  const items: T[] = [];
  const pageKeys: string[] = [];
  let cursor: string | null = null;
  let loading = false;
  let done = false;
  let started = false;

  const model: InfiniteScrollModel<T> = {
    get items() {
      return items;
    },
    get pageKeys() {
      return pageKeys;
    },
    get cursor() {
      return cursor;
    },
    get loading() {
      return loading;
    },
    get done() {
      return done;
    },
    async loadMore() {
      if (loading || done) return false;
      loading = true;
      try {
        const page = await fetchPage(started ? cursor : null);
        started = true;
        if (pageKeys.includes(page.pageKey)) {
          return false;
        }
        pageKeys.push(page.pageKey);
        items.push(...page.items);
        cursor = page.nextCursor;
        if (page.nextCursor === null) done = true;
        return true;
      } finally {
        loading = false;
      }
    },
  };

  return model;
}

// The server's newest-first list of ids at each page fetch; deletes hit recent posts.
export function feedHistory(rng: Rng, pages: number, arrivals: number, deletes: number, start = 1000): number[][] {
  const poisson = (mean: number) => {
    let k = 0;
    for (let p = rng.next(); p > Math.exp(-mean); p *= rng.next()) k++;
    return k;
  };
  let list = Array.from({ length: start }, (_, i) => start - i);
  let next = start + 1;
  const out: number[][] = [];
  for (let k = 0; k < pages; k++) {
    if (k > 0) {
      const add = poisson(arrivals);
      list = [...Array.from({ length: add }, (_, i) => next + add - 1 - i), ...list];
      next += add;
      for (let d = poisson(deletes); d > 0; d--) list.splice(Math.floor(rng.next() * 200), 1);
    }
    out.push(list);
  }
  return out;
}

export const PAGINGS = [
  { how: "offset: page n is rows 20n to 20n+19", kind: "offset" },
  { how: "offset, dropping ids already shown", kind: "dedupe" },
  { how: "offset within the posts that existed at first load", kind: "snapshot" },
  { how: "cursor: posts older than the last one shown", kind: "cursor" },
] as const;
export type Paging = (typeof PAGINGS)[number];

export function readFeed(history: number[][], p: Paging, size = 20) {
  const shown = new Set<number>();
  const top = history[0]![0]!;
  let dups = 0;
  let last = Infinity;
  history.forEach((list, k) => {
    const page =
      p.kind === "cursor"
        ? list.filter((id) => id < last).slice(0, size)
        : (p.kind === "snapshot" ? list.filter((id) => id <= top) : list).slice(k * size, k * size + size);
    for (const id of page) {
      if (!shown.has(id)) shown.add(id);
      else if (p.kind !== "dedupe") dups++;
    }
    if (page.length) last = page[page.length - 1]!;
  });
  const oldest = Math.min(...shown);
  const skipped = history[history.length - 1]!.filter((id) => id <= top && id >= oldest && !shown.has(id)).length;
  return { dups, skipped, shown: shown.size };
}

export type Direction = "up" | "down";

export function createBidirectionalScroll<T>(
  fetchPage: (dir: Direction, cursor: string | null) => Promise<PageResult<T>>,
) {
  const pages: { key: string; items: T[] }[] = [];
  const cursor: Record<Direction, string | null> = { up: null, down: null };
  const done: Record<Direction, boolean> = { up: false, down: false };
  const loading: Record<Direction, boolean> = { up: false, down: false };

  const load = async (dir: Direction): Promise<boolean> => {
    if (loading[dir] || done[dir]) return false;
    loading[dir] = true;
    try {
      const page = await fetchPage(dir, cursor[dir]);
      if (pages.some((p) => p.key === page.pageKey)) return false;
      const entry = { key: page.pageKey, items: page.items };
      if (dir === "down") pages.push(entry);
      else pages.unshift(entry);
      cursor[dir] = page.nextCursor;
      if (page.nextCursor === null) done[dir] = true;
      return true;
    } finally {
      loading[dir] = false;
    }
  };

  return {
    get pageKeys(): string[] {
      return pages.map((p) => p.key);
    },
    get items(): T[] {
      return pages.flatMap((p) => p.items);
    },
    loadUp: () => load("up"),
    loadDown: () => load("down"),
  };
}

export function createWindowedScroll<T>(fetchPage: FetchPage<T>, opts: { maxPages: number }) {
  const pages: { key: string; items: T[] }[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  let done = false;
  let loading = false;

  return {
    get pageKeys(): string[] {
      return pages.map((p) => p.key);
    },
    get items(): T[] {
      return pages.flatMap((p) => p.items);
    },
    get evicted(): number {
      return seen.size - pages.length;
    },
    async loadMore(): Promise<boolean> {
      if (loading || done) return false;
      loading = true;
      try {
        const page = await fetchPage(cursor);
        if (seen.has(page.pageKey)) return false;
        seen.add(page.pageKey);
        pages.push({ key: page.pageKey, items: page.items });
        while (pages.length > opts.maxPages) pages.shift();
        cursor = page.nextCursor;
        if (cursor === null) done = true;
        return true;
      } finally {
        loading = false;
      }
    },
  };
}
