# Interview 01 · Design autocomplete

> 45-minute frontend system design mock. Chapters: 01, 07, 08, 09, 13, 14.

Paired design: [designs/01-typeahead](../designs/01-typeahead/)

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

1. Mobile + desktop web?
2. Offline cache needed?
3. Result list size?
4. Keyboard-first?
5. Auth required?
6. Rate limits?
7. i18n?
8. Analytics on every key?

### Sample assumptions

- Mobile + desktop web? → assume a concrete answer before estimating
- Offline cache needed? → assume a concrete answer before estimating
- Result list size? → assume a concrete answer before estimating
- Keyboard-first? → assume a concrete answer before estimating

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

- [01-debounce-throttle](../01-debounce-throttle/) — run the demo and cite the RESULT number
- [07-request-waterfalls](../07-request-waterfalls/) — run the demo and cite the RESULT number
- [08-abort-races-and-stale](../08-abort-races-and-stale/) — run the demo and cite the RESULT number
- [13-typeahead](../13-typeahead/) — run the demo and cite the RESULT number

## Strong answer outline

Debounce 200ms, abort stale, normalize entities, virtualize long lists, roving tabindex.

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
