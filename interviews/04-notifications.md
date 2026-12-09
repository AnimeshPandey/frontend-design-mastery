# Interview 04 · Design notifications panel

> 45-minute frontend system design mock. Chapters: 01, 08, 10, 21.

Paired design: [designs/04-notifications](../designs/04-notifications/)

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

1. In-app + push?
2. Group by actor?
3. Realtime?
4. Mark-all-read?
5. Mobile sheet?
6. Retention?
7. Sound?
8. Admin vs user?

### Sample assumptions

- In-app + push? → assume a concrete answer before estimating
- Group by actor? → assume a concrete answer before estimating
- Realtime? → assume a concrete answer before estimating
- Mark-all-read? → assume a concrete answer before estimating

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
- [10-optimistic-ui](../10-optimistic-ui/) — run the demo and cite the RESULT number
- [21-accessible-patterns](../21-accessible-patterns/) — run the demo and cite the RESULT number
- [08-abort-races-and-stale](../08-abort-races-and-stale/) — run the demo and cite the RESULT number

## Strong answer outline

Coalesce bursts; optimistic mark-read; abort rapid toggles; polite live region.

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
