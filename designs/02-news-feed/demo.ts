import { createNewsFeedApp } from "./news-feed-app.js";

async function main() {
  console.log("SIMULATION: Design 02 news feed (09+11+12+10)");
  const feed = createNewsFeedApp({
    totalPosts: 10_000,
    pageSize: 20,
    rowHeight: 72,
    viewportHeight: 800,
    overscan: 3,
  });

  await feed.loadMore();
  const mid = feed.window(5000);
  console.log(`[A] after first page, mid-ish scroll window nodes=${mid.nodeCount}`);

  // load a few pages via sentinel
  for (let i = 0; i < 5; i++) await feed.loadMore();
  const unique = new Set(feed.pageKeys);
  console.log(
    `[B] pages loaded=${feed.pageKeys.length} unique=${unique.size} items=${feed.items.length}`,
  );

  const id = feed.items[0]!.id;
  feed.like(id);
  const liked = feed.items.find((p) => p.id === id)!.liked;
  feed.failLike(id);
  const after = feed.items.find((p) => p.id === id)!.liked;
  console.log(`[C] optimistic like=${liked} after fail rollback liked=${after}`);

  feed.renameAuthor("a1", "Ada Lovelace");
  console.log(`[D] author rename → ${feed.authorName("a1")}`);

  // virtualize over large count: load many pages then measure
  while (feed.items.length < 200 && (await feed.loadMore())) {
    /* fill */
  }
  const win = feed.window(3600);
  console.log(
    `\nRESULT: virtualized nodes=${win.nodeCount} (cap << 10000); pages unique=${unique.size}; like rollback liked=${after}; author=${feed.authorName("a1")}.`,
  );
}

void main();
