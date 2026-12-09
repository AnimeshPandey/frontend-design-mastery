import { fakeClock, settle } from "../lib/clock.js";
import { result, section, table } from "../lib/demo-format.js";
import { createInfiniteScroll } from "./infinite-scroll.js";

async function main() {
  const clock = fakeClock(0);
  const LATENCY = 100;
  let fetches = 0;

  const feed = createInfiniteScroll(async (cursor) => {
    fetches++;
    const page = cursor === null ? 0 : Number(cursor);
    await new Promise<void>((resolve) => {
      clock.setTimeout(resolve, LATENCY);
    });
    const next = page + 1;
    return {
      pageKey: `p${page}`,
      items: [`item-${page * 10}`, `item-${page * 10 + 1}`],
      nextCursor: next >= 3 ? null : String(next),
    };
  });

  // Rapid sentinel fires while first page is in flight — loading lock drops them.
  const burst = Promise.all([
    feed.loadMore(),
    feed.loadMore(),
    feed.loadMore(),
  ]);
  await settle(clock, burst, 5000);

  while (!feed.done) {
    const p = feed.loadMore();
    await settle(clock, p, 5000);
  }

  section("SIMULATION: cursor feed, 100 ms pages, terminal after page 2");
  section("[1/3] Rapid sentinel vs loading lock");
  table(
    ["metric", "value"],
    [
      ["fetch attempts (network)", fetches],
      ["pages appended", feed.pageKeys.length],
      ["page keys", feed.pageKeys.join(",")],
      ["items", feed.items.length],
      ["done", String(feed.done)],
    ],
  );
  section("[2/3] What changed");
  section("  Three overlapping loadMore calls collapsed into one in-flight fetch.");
  section("  Later pages appended once each; terminal cursor stopped the loop.");
  section("[3/3] What the numbers mean");
  section("  Without a loading lock, rapid scroll would duplicate page keys.");
  result([
    `fetches ${fetches}; pages [${feed.pageKeys.join(",")}]; items ${feed.items.length}; done=${feed.done}.`,
    "Rapid sentinel fires → one in-flight load; no duplicate page keys; ends at terminal cursor.",
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
