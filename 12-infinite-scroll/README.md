# 12 · Infinite Scroll

> Level: L3 · Part 3 · Builds on: 08, 11

> Cursor pages, a loading lock, and no duplicate page keys under rapid sentinel fires.

## The problem

A feed sentinel fires `IntersectionObserver` callbacks as fast as the user flings. Without a **loading lock**, overlapping `loadMore` calls fetch the same cursor twice, duplicate `pageKey`s, and scramble the list. Offset pagination makes deletes worse; cursors need an explicit end state.

## How it works

![Diagram](../assets/12-infinite-scroll.svg)

- **Cursor**: each page returns `nextCursor` (or `null` when done).
- **Loading lock**: while a fetch is in flight, extra `loadMore` calls return immediately.
- **pageKey set**: refuse to append a key you have already seen.
- **done**: terminal cursor stops the loop.

Production feeds start the next request before the user reaches the end: an `IntersectionObserver` with a `rootMargin` of a screen or two watches the sentinel. Infinite lists also need care the model does not measure. A footer below the feed can never be reached, so its links belong elsewhere. Back navigation loses the scroll position unless the loaded pages and offset are restored. Screen reader users need the ARIA feed pattern, `role="feed"` with `aria-setsize` and `aria-posinset` on each article, to know where they are.

## The code

- [`createInfiniteScroll`](infinite-scroll.ts): `InfiniteScrollModel` with cursor, lock, pageKeys

## Run it

```bash
npx tsx 12-infinite-scroll/demo.ts
npx vitest run 12-infinite-scroll
```

<!-- demo-output:start -->
```text
SIMULATION: cursor feed, 100 ms pages, terminal after page 2
[1/3] Rapid sentinel vs loading lock
metric                    value   
------------------------  --------
fetch attempts (network)  3       
pages appended            3       
page keys                 p0,p1,p2
items                     6       
done                      true    
[2/3] What changed
  Three overlapping loadMore calls collapsed into one in-flight fetch.
  Later pages appended once each; terminal cursor stopped the loop.
[3/3] What the numbers mean
  Without a loading lock, rapid scroll would duplicate page keys.

RESULT: fetches 3; pages [p0,p1,p2]; items 6; done=true.
        Rapid sentinel fires → one in-flight load; no duplicate page keys; ends at terminal cursor.
```
<!-- demo-output:end -->

## Trade-offs

| | Infinite scroll | Paginate |
|---|---|---|
| Continuity | Feels native for feeds | Explicit pages |
| Deep links / SEO | Harder | Easier |
| Failure UX | Retry without dup pages | Retry a page number |

Infinite scroll trades navigability for flow: there are no stable page numbers, deep links are harder and the footer is unreachable. Pair it with a visible end state, and consider a Load more button for lists that must be crawlable.

**Model limits:** a scripted cursor API that never fails; it omits error and retry states, items inserted while paging, memory growth without windowing and scroll restoration on Back.

## How it's done in production

- [Intersection Observer](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
- Cursor pagination on most social feed APIs
- Prefetch next page when the sentinel is within `rootMargin`
- MDN [`rootMargin`](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/rootMargin): how far before the sentinel the callback fires
- Google Search Central [Pagination and incremental page loading](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading): what crawlers can and cannot see
- Slack Engineering [Evolving API pagination](https://slack.engineering/evolving-api-pagination-at-slack/): why Slack moved from offsets to cursors

## Interview angle

1. Offset vs cursor pagination for an infinite feed? *Hint:* Cursors anchor to a position, so inserts and deletes do not shift pages the way offsets do, avoiding duplicates and gaps. *Follow-up:* Deletes mid-list.
2. Prevent duplicate page loads under rapid scroll. *Hint:* A loading lock returns immediately while a fetch is in flight, and a pageKey set refuses a key that was already appended. *Follow-up:* Where does the lock live when two components share the feed?
3. How would you design chat history that scrolls in both directions? *Hint:* Keep cursors for both directions, prepend while preserving the scroll offset, and cap loaded pages to bound memory. *Follow-up:* How do you stop the viewport jumping when older messages prepend?
4. Restore scroll position when returning to a feed? *Hint:* Persist the cursor list and scroll offset in the router or a cache, then rehydrate the same pages before restoring position. *Follow-up:* What if the feed changed while the user was away?
5. How do you tune IntersectionObserver rootMargin for a feed? *Hint:* A positive bottom margin fires the sentinel before the user arrives, hiding latency; larger margins prefetch more but waste data. *Follow-up:* How would you pick the margin from measured fetch latency?
6. Error retry UX without dup pages. *Hint:* Keep the failed cursor, show an inline retry and reuse the same page key, so a successful retry appends exactly once. *Follow-up:* Should failures retry automatically with backoff?
7. SEO implications of infinite scroll. *Hint:* Crawlers do not scroll, so content beyond the first load needs crawlable paginated URLs or a Load more link fallback. *Follow-up:* How would you expose page URLs without breaking the feed UX?
8. When should you prefetch the next page? *Hint:* When the sentinel is within a margin of the end and the connection is fast, since prefetching spends data to hide latency. *Follow-up:* How do you avoid prefetching on metered connections?

## Red flags

- page++ races with no lock
- Duplicate keys in the list
- No terminal/empty/error state
- Mounting every loaded row with no virtualization (ch 11)

## Challenges

1. **`createBidirectionalScroll`**: up + down cursors without dup keys.
2. **`createWindowedScroll`**: evict pages outside `maxPages`.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/12-infinite-scroll).

## Go further

- [Chapter 11](../11-virtualized-list/) virtualization + [chapter 18](../18-images-and-cls/) image CLS for feed cards
- Twitter/Instagram eng posts on timeline cursors
