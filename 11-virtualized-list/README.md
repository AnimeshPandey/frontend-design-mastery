# 11 · Virtualized List

> Render tens of thousands of rows without mounting tens of thousands of DOM nodes.

## The problem

A feed, log viewer, or spreadsheet has 50,000 rows. Mounting one DOM node per row freezes low-end phones, blows memory, and makes style/layout work scale with dataset size. **Windowing** (virtualization) mounts only the rows that intersect the viewport, plus a small **overscan** buffer.

## How it works

![Diagram](../assets/11-virtualized-list.svg)

Given `rowHeight`, `viewportHeight`, and `scrollTop`:

1. `totalHeight = rowCount * rowHeight` — keeps the scrollbar honest via a spacer.
2. `start` / `end` — indices of rows to mount (visible range ± overscan).
3. `offsetY = start * rowHeight` — translate the window so rows sit in the right place.

Property: for any scroll position, every actually visible index lies inside `[start, end)`.

## The code

- [`virtualize`](virtualized-list.ts) — pure function, easy to property-test

## Run it

```bash
npx tsx 11-virtualized-list/demo.ts
npx vitest run 11-virtualized-list
```

<!-- demo-output:start -->
```text
SIMULATION: 50,000 rows, 36 px each, 600 px viewport, overscan 3
[1/3] DOM nodes if you mount every row vs a window
strategy          scrollTop  nodes
----------------  ---------  -----
naive (all rows)  0          50000
virtualized       0          20   
virtualized       20000      23   
[2/3] Window math
  At scrollTop=20000: start=552 end=575 offsetY=19872
  totalHeight=1800000 (spacer keeps the scrollbar honest)
[3/3] What the numbers mean
  Virtualization keeps DOM size near viewport size, not dataset size.

RESULT: naive 50000 nodes; virtualized 23 nodes at mid-list (overscan 3).
        50,000 rows stay scrollable without mounting 50,000 DOM nodes.
```
<!-- demo-output:end -->

## Trade-offs

| | Virtualize | Paginate |
|---|---|---|
| Scroll feel | Continuous | Chunked |
| Find-in-page / a11y | Harder — only a window exists | Easier per page |
| Variable heights | Needs measurement cache | Simpler |

## How it's done in production

- [TanStack Virtual](https://tanstack.com/virtual) / react-window ideas
- ARIA grid/list patterns still need a keyboard model (chapter 14)
- Prefer pagination when SEO or shareable row URLs matter more than infinite canvas

## Interview angle

1. Design a 100k-row feed — DOM strategy? *Follow-up:* measure success.
2. How do you pick overscan?
3. Variable heights — approaches?
4. Keyboard / screen reader issues?
5. `scrollToIndex` with estimates?
6. Horizontal matrices — what changes?
7. When is pagination better?
8. How do property tests catch off-by-one windows?

## Red flags

- Rendering 50k DOM nodes “for simplicity”
- Overscan 0 causing blank flashes on fast fling
- Ignoring a11y for virtualized widgets

## Challenges

1. **`virtualizeVariable`** — estimate + measured heights.
2. **`virtualizeGrid`** — window rows and columns.

## Go further

- Sticky headers inside virtual lists
- Chapter 12 infinite scroll + chapter 04 layout thrashing
