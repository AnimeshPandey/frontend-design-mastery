import { describe, expect, it } from "vitest";
import { createNewsFeedApp } from "./news-feed-app.js";

describe("design 02 news-feed-app", () => {
  it("does not duplicate page keys under rapid loadMore", async () => {
    const feed = createNewsFeedApp({
      totalPosts: 100,
      pageSize: 10,
      rowHeight: 40,
      viewportHeight: 400,
      overscan: 2,
    });
    await Promise.all([feed.loadMore(), feed.loadMore(), feed.loadMore()]);
    expect(new Set(feed.pageKeys).size).toBe(feed.pageKeys.length);
  });

  it("rolls back optimistic like on failure", async () => {
    const feed = createNewsFeedApp({
      totalPosts: 20,
      pageSize: 10,
      rowHeight: 40,
      viewportHeight: 400,
      overscan: 1,
    });
    await feed.loadMore();
    const id = feed.items[0]!.id;
    feed.like(id);
    expect(feed.items[0]!.liked).toBe(true);
    feed.failLike(id);
    expect(feed.items[0]!.liked).toBe(false);
  });
});
