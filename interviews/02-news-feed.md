# Interview 02 · Design an infinite news feed

> 45-minute frontend system design mock. Chapters: 09, 10, 11, 12, 18, 19, 28. Paired design: [designs/02-news-feed](../designs/02-news-feed/).

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Media, likes, login state, SEO, realtime |
| Estimate | 5 | Nodes per item, requests per minute, image weight |
| API and client model | 5 | Cursor feed, like endpoint, entities |
| Component tree | 10 | Virtualizer, rows, image slots, store |
| Deep dives | 15 | Windowing, no duplicate pages, shared entities, optimistic like, CLS |
| Wrap | 5 | SEO shell, video, long-session memory |

## Clarifying questions

1. What kind of feed is it? → An Instagram-style feed of image posts from followed accounts.
2. How big is each post? → About 500 words of text plus up to four images.
3. Are likes optimistic? → Yes, a like should flip instantly and roll back on failure.
4. Is it logged-in only? → Yes, so the feed is personalised and not cacheable at the CDN.
5. Do new posts arrive live? → A "new posts" toast is enough; full live insertion is out of scope.
6. Is SEO required? → Not for the feed itself, only for public profile pages.
7. Which devices matter? → Mid-tier phones on 4G, so image weight and memory matter most.
8. What about autoplay video? → Muted, only when the item is in view, one at a time.
9. How long are sessions? → Up to an hour of continuous scrolling.

## Client-cost estimate

- **DOM:** about 20 items per viewport at roughly 200 nodes each is about 4,000 nodes, which is already the floor for the visible set, so also cut nodes per row. Mounting every loaded item after 50 pages of 20 is about 1,000 items and roughly 200,000 nodes, so the list must be virtualized.
- **Network:** scrolling about 2 pages per minute is about 40 items per minute of feed JSON, small next to the images.
- **Images:** image bytes dominate LCP and CLS, so every slot needs reserved dimensions.
- **Memory:** an hour of scrolling grows the entity store, so it needs bounds and unmount cleanup.

## API and client model

- `GET /feed?cursor=` returns `{ items, nextCursor }`, where `nextCursor` is null at the end.
- `POST /items/:id/like` toggles a like and returns the new count.
- Client state: an entity store for posts and actors, a list of post ids per cursor, page keys already appended, and an optimistic queue for likes.

## Component tree

```text
FeedRoute
  FeedVirtualizer (window of rows + spacer)
    FeedRow
      ActorHeader (reads actor entity)
      ImageSlot (reserved aspect box)
      LikeButton (optimistic)
  InfiniteScrollModel (sentinel, loading lock, cursor)
EntityStore (posts, actors) + OptimisticQueue
```

## Deep dives

- [11 virtualized list](../chapters/part-03/11-virtualized-list/): a naive list mounts 50,000 nodes while the virtualized one mounts 23 at mid-list, which is why the feed windows its rows.
- [12 infinite scroll](../chapters/part-03/12-infinite-scroll/): rapid sentinel fires produce 3 fetches and 6 items with no duplicate page keys, because a loading lock refuses overlapping loads.
- [09 normalized cache](../chapters/part-02/09-normalized-cache/): 1 updateEntity changes the actor name in 3 lists at once, so a renamed account updates every row that shows it.
- [10 optimistic UI](../chapters/part-02/10-optimistic-ui/): the optimistic like paints at 0 ms against 200 ms for a pessimistic flow, and a failure restores the exact snapshot.
- [18 images and CLS](../chapters/part-04/18-images-and-cls/): an unsized image scores a CLS of 1.0000 while a reserved box scores 0.0000, so every post image declares width and height.
- [28 realtime transport](../chapters/part-06/28-realtime-transport/): an optional new-post toast over SSE replays from the last event id, and 20 drops cost 4 opens with backoff against 20 without.

The design demo caps virtualized nodes at 18 for a 10,000-post feed, loads pages with unique keys and rolls back a failed like.

## Accessibility and security

Virtualization removes offscreen posts from find-in-page and from screen reader navigation, so expose the item count and position with `aria-setsize` and `aria-posinset` and keep focus on a mounted row. Announce like changes politely and announce a rollback. Post text is user-generated, so render it as text and sanitize any rich formatting; use an HttpOnly, SameSite session cookie and protect the like endpoint against CSRF.

## Wrap

Serve an app shell for fast first paint, load the first page with the HTML to avoid a request waterfall, pause video outside the viewport, and watch memory over long sessions: [19 memory leaks](../chapters/part-04/19-memory-leaks/) shows 100 retained listeners without cleanup against 2 with it. Track LCP, CLS, INP while scrolling and the like rollback rate.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Uses cursor pagination with an intersection sentinel, normalizes posts by id and virtualizes once the list passes a few hundred items.
- **Senior:** Reserves media space so new items and late images cause no layout shift, and keeps scroll position on Back.
- **Senior:** Applies likes optimistically with rollback and deduplicates posts that arrive twice across pages.
- **Staff:** Separates the feed shell from post types so other teams can ship a new card type without touching the list.
- **Staff:** Defines the feed API's cursor and ranking contract and how a ranking change is rolled out without breaking cached pages.
- **Staff:** Instruments scroll depth, dropped frames and time to first post per device class, with alerts on regressions.
- **Principal:** Decides where ranking runs and what personalization is worth against cache hit rate and cost.
- **Principal:** Frames the feed as a platform with a budget per card type, so one team's heavy card cannot slow everyone's feed.
- **Principal:** Plans for the next client (native, email digest) and what of the feed model must be shared with it.

## Red flags

- Mounting every loaded post in the DOM
- Page-number pagination or a page++ race with no loading lock
- Images without width and height
- Deep-cloning server trees into each row instead of a normalized store
- An optimistic like with no rollback path

## Follow-ups

1. What happens to scroll position when the user opens a post and comes back?
2. How do you handle a deleted post that is already in the loaded pages?
3. How would you add a "jump to latest" control without losing place?
4. How do you decide how many pages to keep before evicting?
5. What would you change for a feed of videos instead of images?
6. How do you measure whether virtualization actually helped?
