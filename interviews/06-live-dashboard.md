# Interview 06 · Design live metrics dashboard

> 45-minute frontend system design mock. Chapters: 05, 07, 08, 09, 20, 28.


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

1. Widget count?
2. Tick rate?
3. Shareable URL?
4. Offline?
5. Alerting?
6. Role-based?
7. Chart lib weight?
8. Mobile?

### Sample assumptions

- Widget count? → assume a concrete answer before estimating
- Tick rate? → assume a concrete answer before estimating
- Shareable URL? → assume a concrete answer before estimating
- Offline? → assume a concrete answer before estimating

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

- [28-realtime-transport](../28-realtime-transport/) — run the demo and cite the RESULT number
- [05-long-tasks-and-yield](../05-long-tasks-and-yield/) — run the demo and cite the RESULT number
- [20-web-vitals](../20-web-vitals/) — run the demo and cite the RESULT number
- [09-normalized-cache](../09-normalized-cache/) — run the demo and cite the RESULT number

## Strong answer outline

Avoid full-dashboard re-render per tick; WS backpressure; vitals of the dashboard itself.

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
