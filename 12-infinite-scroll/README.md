# 12 · Infinite Scroll

> Cursor pages, a loading lock, and no duplicate page keys under rapid sentinel fires.

## The problem

A feed sentinel fires `IntersectionObserver` callbacks as fast as the user flings. Without a **loading lock**, overlapping `loadMore` calls fetch the same cursor twice, duplicate `pageKey`s, and scramble the list. Offset pagination makes deletes worse; cursors need an explicit end state.

## How it works

![Diagram](../assets/12-infinite-scroll.svg)

- **Cursor** — each page returns `nextCursor` (or `null` when done).
- **Loading lock** — while a fetch is in flight, extra `loadMore` calls return immediately.
- **pageKey set** — refuse to append a key you have already seen.
- **done** — terminal cursor stops the loop.

## The code

- [`createInfiniteScroll`](infinite-scroll.ts) — `InfiniteScrollModel` with cursor, lock, pageKeys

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

## How it's done in production

- [Intersection Observer](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
- Cursor pagination on most social feed APIs
- Prefetch next page when the sentinel is within `rootMargin`

## Interview angle

1. Offset vs cursor pagination for an infinite feed? *Follow-up:* Deletes mid-list.
2. Prevent duplicate page loads under rapid scroll.
3. Bidirectional chat history scroll — design.
4. Restore scroll position when returning to a feed?
5. IntersectionObserver rootMargin tuning.
6. Error retry UX without dup pages.
7. SEO implications of infinite scroll.
8. Prefetch next page — when?

## Red flags

- page++ races with no lock
- Duplicate keys in the list
- No terminal/empty/error state
- Mounting every loaded row with no virtualization (ch 11)

## Challenges

1. **`createBidirectionalScroll`** — up + down cursors without dup keys.
2. **`createWindowedScroll`** — evict pages outside `maxPages`.

## Go further

- Chapter 11 virtualization + chapter 18 image CLS for feed cards
- Twitter/Instagram eng posts on timeline cursors
