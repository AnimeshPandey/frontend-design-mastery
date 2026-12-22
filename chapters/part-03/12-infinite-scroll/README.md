# 12 · Infinite Scroll

> Level: L3 · Part 3 · Builds on: 08, 11

> Cursor pages, a loading lock, and no duplicate page keys under rapid sentinel fires.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/12-infinite-scroll/). Bug cases on this topic: [IntersectionObserver for Lazy UI](https://frontendcasebook.com/intersection-observer-lazy/), [Cursor Pagination vs Offset](https://frontendcasebook.com/pagination-cursor/), [Infinite Scroll vs Paginated Footer](https://frontendcasebook.com/infinite-scroll-footer/).
<!-- casebook:end -->

## The problem

A feed sentinel's `IntersectionObserver` callback runs each time the sentinel enters or leaves range, so a fling back and forth can call `loadMore` again before the last fetch returns. Without a **loading lock**, overlapping `loadMore` calls fetch the same cursor twice, duplicate `pageKey`s, and scramble the list. Offset pagination repeats or skips posts when the list changes between pages; cursors need an explicit end state.

## How it works

![Diagram](diagram.svg)

- **Cursor**: each page returns `nextCursor` (or `null` when done).
- **Loading lock**: while a fetch is in flight, extra `loadMore` calls return immediately.
- **pageKey set**: refuse to append a key you have already seen.
- **done**: terminal cursor stops the loop.

Production feeds start the next request before the user reaches the end: an `IntersectionObserver` with a bottom `rootMargin` watches the sentinel, so the callback runs while the sentinel is still off screen. The margin should cover the distance scrolled during one fetch. This book's rule of thumb is a screen or two; [Chrome's own image lazy loading](https://web.dev/articles/browser-level-image-lazy-loading#improved-thresholds) starts 1250 px early on 4G and 2500 px on 3G. Infinite lists also need care the model does not measure. A footer below the feed stays out of reach until the last page loads, so its links belong elsewhere. Back navigation loses the scroll position unless the page comes back from the [back/forward cache](https://web.dev/articles/bfcache#how-bfcache-works) or the app restores the loaded pages and offset. Screen reader users need the ARIA feed pattern, `role="feed"` with `aria-setsize` and `aria-posinset` on each article, to know where they are.

The demo's third section checks why the model pages by cursor. `feedHistory` replays the server's list for 300 readers who each load 10 pages of 20 while about 4 posts arrive and 0.5 are deleted between pages, and `readFeed` pages it four ways. Offset paging showed 9953 duplicates, about one row in six, because each new post pushed the rest down a row; deletes pulled rows up and skipped 19 posts that the inserts did not cancel out. Dropping ids already shown hid the duplicates, but pages came back short, so readers saw 50047 distinct posts instead of 60000. Paging only the posts that existed at first load stopped the duplicates, yet the deletes alone then skipped 656 posts. A cursor, posts older than the last one shown, showed every post once.

## The code

- [`createInfiniteScroll`](infinite-scroll.ts): `InfiniteScrollModel` with cursor, lock, pageKeys

## Run it

```bash
npx tsx chapters/part-03/12-infinite-scroll/demo.ts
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
[3/3] 300 readers, 10 pages of 20 each, about 4 new posts and 0.5 deletes between pages
paging                                              duplicates shown  posts skipped  distinct posts shown
--------------------------------------------------  ----------------  -------------  --------------------
offset: page n is rows 20n to 20n+19                9953              19             50047
offset, dropping ids already shown                  0                 19             50047
offset within the posts that existed at first load  0                 656            60000
cursor: posts older than the last one shown         0                 0              60000

RESULT: fetches 3; pages [p0,p1,p2]; items 6; done=true.
        Rapid sentinel fires → one in-flight load; no duplicate page keys; ends at terminal cursor.
        300 readers: offset paging showed 9953 duplicates and skipped 19 posts; dropping seen ids hid the duplicates but still skipped 19; paging the first-load snapshot skipped 656; a cursor showed 0 duplicates and skipped 0.
```
<!-- demo-output:end -->

## Trade-offs

| | Infinite scroll | Paginate |
|---|---|---|
| Continuity | Feels native for feeds | Explicit pages |
| Deep links / SEO | Harder | Easier |
| Failure UX | Retry without dup pages | Retry a page number |

Infinite scroll trades navigability for flow: there are no stable page numbers, deep links are harder and the footer is out of reach until the end. Pair it with a visible end state, and give a list that must be crawlable a real URL per page, linked with `<a href>`: Google's crawler does not click Load more buttons.

Offset paging is only safe on a list that does not change while someone reads it. A cursor needs a unique, stable sort key, such as a timestamp plus an id to break ties, and gives up jumping straight to page n.

**Model limits:** a scripted cursor API that never fails; it omits error and retry states, memory growth without windowing and scroll restoration on Back. Only the paging comparison adds posts while paging; it deletes only among the 200 newest posts and counts skips only between the newest and oldest post each reader saw.

## How it's done in production

- [Intersection Observer](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
- Cursor pagination in social APIs: Meta's [Graph API](https://developers.facebook.com/docs/graph-api/results#cursors) calls cursor-based paging the most efficient method, and [X API v2](https://docs.x.com/x-api/fundamentals/pagination#how-pagination-works) returns a `next_token` until the last page
- Prefetch next page when the sentinel is within `rootMargin`
- MDN [`rootMargin`](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/rootMargin): the margin added to the root's box, so the callback can fire before the sentinel is on screen
- Google Search Central [Pagination and incremental page loading](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading): what crawlers can and cannot see
- Slack Engineering [Evolving API pagination](https://slack.engineering/evolving-api-pagination-at-slack/): why Slack moved from offsets to cursors

## Interview angle

1. Offset or cursor pagination for an infinite feed? *Hint:* Offsets shift when posts arrive or go: 9953 duplicates across 300 readers, while a cursor showed every post once. *Follow-up:* What sort key keeps a cursor stable?
2. Why doesn't dropping duplicate ids fix offset paging? *Hint:* It hides them, but pages come back short: 50047 distinct posts instead of 60000, and deletes still skip posts. *Follow-up:* How would a reader notice short pages?
3. What do deletes do to offset paging? *Hint:* They pull later rows up, so a page boundary jumps over them: paging only the posts from first load still skipped 656. *Follow-up:* Why did plain offsets skip only 19?
4. How do you prevent duplicate page loads under rapid scroll? *Hint:* A loading lock returns while a fetch is in flight and a page-key set refuses a key already appended: three overlapping calls made one fetch. *Follow-up:* Where does the lock live when two components share the feed?
5. How would you design chat history that scrolls in both directions? *Hint:* Keep a cursor at each end (challenge 1), preserve the scroll offset when prepending and cap loaded pages (challenge 2). *Follow-up:* How do you stop the viewport jumping when older messages prepend?
6. How do you restore the scroll position when returning to a feed? *Hint:* Persist the cursors and offset in the router or a cache, rehydrate the same pages, then restore the position. *Follow-up:* What if the feed changed while the user was away?
7. How do you tune the `IntersectionObserver` `rootMargin` for a feed? *Hint:* A bottom margin fires the sentinel before it is on screen; a screen or two is this book's rule of thumb, and Chrome lazy-loads images 1250 px ahead on 4G. *Follow-up:* How would you pick the margin from measured latency?
8. How do you make a feed usable with a screen reader and crawlable? *Hint:* Use `role="feed"` with `aria-setsize` and `aria-posinset`; Google's crawler does not scroll or click, so expose paginated URLs or a Load more link. *Follow-up:* How do you expose page URLs without breaking the feed?

## Red flags

- page++ races with no lock
- Duplicate keys in the list
- No terminal/empty/error state
- Mounting every loaded row with no virtualization (ch 11)

## Challenges

1. **`createBidirectionalScroll`**: up + down cursors without dup keys.
2. **`createWindowedScroll`**: evict pages outside `maxPages`.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/12-infinite-scroll).

## Go further

- [Chapter 11](../11-virtualized-list/) virtualization + [chapter 18](../../part-04/18-images-and-cls/) image CLS for feed cards
- X API [timelines integration guide](https://docs.x.com/x-api/posts/timelines/integrate#pagination): `pagination_token` for the next page, `since_id` for posts newer than an id
