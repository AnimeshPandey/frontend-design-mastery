# Interview 05 · Design spreadsheet/data grid

> 45-minute frontend system design mock. Chapters: 04, 05, 11, 14, 15.

Paired design: [designs/03-data-grid](../designs/03-data-grid/)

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

1. Editable cells?
2. Row count?
3. Formulas?
4. Collaborative?
5. Export?
6. Frozen columns?
7. Mobile?
8. Undo depth?

### Sample assumptions

- Editable cells? → assume a concrete answer before estimating
- Row count? → assume a concrete answer before estimating
- Formulas? → assume a concrete answer before estimating
- Collaborative? → assume a concrete answer before estimating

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
- [04-layout-thrashing](../04-layout-thrashing/) — run the demo and cite the RESULT number
- [15-undo-redo](../15-undo-redo/) — run the demo and cite the RESULT number
- [05-long-tasks-and-yield](../05-long-tasks-and-yield/) — run the demo and cite the RESULT number

## Strong answer outline

Virtual rows; batch layout; undo stack; keyboard focus model; yield on heavy compute.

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
