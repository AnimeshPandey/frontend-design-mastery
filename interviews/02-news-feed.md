# Interview 02 · Design infinite news feed

> 45-minute frontend system design mock. Chapters: 09, 10, 11, 12, 18.

Paired design: [designs/02-news-feed](../designs/02-news-feed/)

## Time box

| Step | Minutes |
|------|---------|
| Clarify | 5 |
| Estimate (client cost) | 5 |
| API & client model | 5 |
| Component tree | 10 |
| Deep dives | 15 |
| Wrap | 5 |

## Clarifying questions

1. Media-heavy?
2. Like/comment writes?
3. Realtime inserts?
4. Ads?
5. Logged-in only?
6. Target low-end Android?
7. Deep links to posts?
8. Moderation HTML?

### Sample assumptions

- Media-heavy? → assume a concrete answer before estimating
- Like/comment writes? → assume a concrete answer before estimating
- Realtime inserts? → assume a concrete answer before estimating
- Ads? → assume a concrete answer before estimating

## Client-cost estimate (example)

Say assumptions out loud: DOM budget for visible rows, requests/min after debounce, main-thread >50ms is a long task, memory for unbounded caches.

Work a sketch: viewport rows × nodes/row; keystroke rate × debounce; media weight.

## API & client model

Sketch endpoints + normalized entities + cache keys. Prefer ids in lists, entities in a store ([09-normalized-cache](../09-normalized-cache/)).

## Component tree

```
Route
  Shell
    PrimarySurface
      VirtualWindow / Form / Stream
    LiveRegion / FocusTrap as needed
```

Wire data flow arrows verbally: user event → optimistic state → network → confirm/rollback.

## Deep dives

- [11-virtualized-list](../11-virtualized-list/) — run the demo and cite the RESULT number
- [12-infinite-scroll](../12-infinite-scroll/) — run the demo and cite the RESULT number
- [10-optimistic-ui](../10-optimistic-ui/) — run the demo and cite the RESULT number
- [18-images-and-cls](../18-images-and-cls/) — run the demo and cite the RESULT number

## Strong answer outline

Virtualize 10k posts; cursor pages without dups; optimistic like with rollback; reserve image space.

Practice aloud in 2 minutes before the deep dives.

## Wrap

Bottlenecks, a11y (focus, announcements), security (XSS, tokens), metrics (LCP/INP/CLS). Name what you would measure first in production.

## Red flags

- Skipping AbortController / latest-wins
- Mounting huge lists without virtualization
- Debouncing irreversible actions
- Tokens in localStorage
- Ignoring CLS from unsized media
- await-in-loop waterfalls without justification

## Follow-ups

1. What breaks on a low-end Android phone?
2. How do you test races with a fake clock?
3. Where does SSR change the design?
4. What is the losing alternative you rejected?
5. Which demo number would you cite under pressure?
