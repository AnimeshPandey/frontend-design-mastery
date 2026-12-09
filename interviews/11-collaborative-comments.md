# Interview 11 · Design collaborative comments

> 45-minute frontend system design mock. Chapters: 08, 09, 10, 15, 23, 28.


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

1. Doc sidebar?
2. Simultaneous editors?
3. Auth cookies?
4. Rich text?
5. Offline?
6. Mentions?
7. Moderation?
8. Presence?

### Sample assumptions

- Doc sidebar? → assume a concrete answer before estimating
- Simultaneous editors? → assume a concrete answer before estimating
- Auth cookies? → assume a concrete answer before estimating
- Rich text? → assume a concrete answer before estimating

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
- [10-optimistic-ui](../10-optimistic-ui/) — run the demo and cite the RESULT number
- [23-tokens-and-storage](../23-tokens-and-storage/) — run the demo and cite the RESULT number
- [22-xss-safe-html](../22-xss-safe-html/) — run the demo and cite the RESULT number

## Strong answer outline

WS events; optimistic add with rollback; local undo only; never raw HTML; session cookies.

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
