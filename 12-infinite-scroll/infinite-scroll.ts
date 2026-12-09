/**
 * Cursor-based infinite scroll with a loading lock so rapid sentinel
 * intersections cannot duplicate pages.
 */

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
