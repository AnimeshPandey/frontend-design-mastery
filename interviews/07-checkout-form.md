# Interview 07 · Design multi-step checkout UI

> 45-minute frontend system design mock. Chapters: 08, 10, 15, 21, 23, 25.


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

1. Guest checkout?
2. Payment iframe?
3. Mobile web?
4. Cart persistence?
5. Address autocomplete?
6. Taxes?
7. A11y errors?
8. SEO?

### Sample assumptions

- Guest checkout? → assume a concrete answer before estimating
- Payment iframe? → assume a concrete answer before estimating
- Mobile web? → assume a concrete answer before estimating
- Cart persistence? → assume a concrete answer before estimating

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

- [10-optimistic-ui](../10-optimistic-ui/) — run the demo and cite the RESULT number
- [23-tokens-and-storage](../23-tokens-and-storage/) — run the demo and cite the RESULT number
- [25-client-routing](../25-client-routing/) — run the demo and cite the RESULT number
- [21-accessible-patterns](../21-accessible-patterns/) — run the demo and cite the RESULT number

## Strong answer outline

Pessimistic pay; dirty navigation blocker; httpOnly session; announce errors; no debounced Pay.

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
