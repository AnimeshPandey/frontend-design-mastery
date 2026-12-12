/**
 * Design 02 — News feed: normalize (09) + virtualize (11) + infinite scroll (12) + optimistic like (10).
 */
import { EntityStore } from "../../chapters/part-02/09-normalized-cache/normalized-cache.js";
import { OptimisticQueue } from "../../chapters/part-02/10-optimistic-ui/optimistic-ui.js";
import { virtualize } from "../../chapters/part-03/11-virtualized-list/virtualized-list.js";
import {
  createInfiniteScroll,
  type FetchPage,
} from "../../chapters/part-03/12-infinite-scroll/infinite-scroll.js";

export type Post = { id: string; authorId: string; text: string; liked: boolean };
export type Author = { id: string; name: string };

export type NewsFeedApp = {
  loadMore(): Promise<boolean>;
  window(scrollTop: number): { start: number; end: number; nodeCount: number };
  like(postId: string): void;
  confirmLike(postId: string): void;
  failLike(postId: string): void;
  renameAuthor(authorId: string, name: string): void;
  readonly items: ReadonlyArray<Post>;
  readonly pageKeys: ReadonlyArray<string>;
  authorName(id: string): string | undefined;
};

export function createNewsFeedApp(opts: {
  totalPosts: number;
  pageSize: number;
  rowHeight: number;
  viewportHeight: number;
  overscan: number;
  fetchPage?: FetchPage<Post>;
}): NewsFeedApp {
  const authors = new EntityStore<Author>();
  const posts = new EntityStore<Post>();
  authors.upsert({ id: "a1", name: "Ada" });

  const defaultFetch: FetchPage<Post> = async (cursor) => {
    const start = cursor ? Number(cursor) : 0;
    if (start >= opts.totalPosts) {
      return { pageKey: `p${start}`, items: [], nextCursor: null };
    }
    const end = Math.min(start + opts.pageSize, opts.totalPosts);
    const items: Post[] = [];
    for (let i = start; i < end; i++) {
      const post: Post = {
        id: `p${i}`,
        authorId: "a1",
        text: `Post ${i}`,
        liked: false,
      };
      posts.upsert(post);
      items.push(post);
    }
    return {
      pageKey: `p${start}`,
      items,
      nextCursor: end < opts.totalPosts ? String(end) : null,
    };
  };

  const scroll = createInfiniteScroll(opts.fetchPage ?? defaultFetch);
  const likes = new OptimisticQueue<{ liked: Record<string, boolean> }>({
    liked: {},
  });

  const materialize = (): Post[] =>
    scroll.items.map((p) => {
      const liked = likes.getState().liked[p.id] ?? p.liked;
      return { ...p, liked };
    });

  return {
    loadMore: () => scroll.loadMore(),
    window(scrollTop) {
      const items = materialize();
      const win = virtualize({
        rowCount: Math.max(items.length, 1),
        rowHeight: opts.rowHeight,
        viewportHeight: opts.viewportHeight,
        overscan: opts.overscan,
        scrollTop,
      });
      return {
        start: win.start,
        end: win.end,
        nodeCount: win.visibleCount,
      };
    },
    like(postId) {
      const cur = likes.getState();
      likes.apply(`like-${postId}`, {
        liked: { ...cur.liked, [postId]: true },
      });
    },
    confirmLike(postId) {
      likes.confirm(`like-${postId}`);
      const p = posts.get(postId);
      if (p) posts.upsert({ ...p, liked: true });
    },
    failLike(postId) {
      likes.rollback(`like-${postId}`);
    },
    renameAuthor(authorId, name) {
      authors.upsert({ id: authorId, name });
    },
    get items() {
      return materialize();
    },
    get pageKeys() {
      return scroll.pageKeys;
    },
    authorName(id) {
      return authors.get(id)?.name;
    },
  };
}
