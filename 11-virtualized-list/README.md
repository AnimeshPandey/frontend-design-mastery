# 11 · Virtualized List

> Level: L3 · Part 3 · Builds on: 04

> Render tens of thousands of rows without mounting tens of thousands of DOM nodes.

## The problem

A feed, log viewer, or spreadsheet has 50,000 rows. Mounting one DOM node per row freezes low-end phones, blows memory, and makes style/layout work scale with dataset size. **Windowing** (virtualization) mounts only the rows that intersect the viewport, plus a small **overscan** buffer.

## How it works

![Diagram](../assets/11-virtualized-list.svg)

Given `rowHeight`, `viewportHeight`, and `scrollTop`:

1. `totalHeight = rowCount * rowHeight`: keeps the scrollbar honest via a spacer.
2. `start` / `end`: indices of rows to mount (visible range ± overscan).
3. `offsetY = start * rowHeight`: translate the window so rows sit in the right place.

Property: for any scroll position, every actually visible index lies inside `[start, end)`.

## The code

- [`virtualize`](virtualized-list.ts): pure function, easy to property-test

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
| Find-in-page / a11y | Harder: only a window of rows is in the DOM | Easier per page |
| Variable heights | Needs measurement cache | Simpler |

Virtualization trades DOM weight for bookkeeping: scroll maths, measured heights, focus handling and find-in-page workarounds. Below a few thousand simple rows it is usually premature; above that, the demo's drop from 50,000 nodes to 23 is the argument.

**Model limits:** fixed row heights and one scroll position; it omits variable or measured heights, scroll anchoring, sticky headers and the cost of mounting each row.

## How it's done in production

- [TanStack Virtual](https://tanstack.com/virtual) / react-window ideas
- ARIA grid/list patterns still need a keyboard model (chapter 14)
- Prefer pagination when SEO or shareable row URLs matter more than infinite canvas
- [react-window](https://github.com/bvaughn/react-window): the small fixed/variable-size windowing library most apps start with
- MDN [`content-visibility`](https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility): browser-native skipping of offscreen rendering work
- web.dev [Virtualize large lists with react-window](https://web.dev/articles/virtualize-long-lists-react-window): measured before and after

## Interview angle

1. What DOM strategy would you use for a 100k-row feed? *Hint:* Window the list with a spacer for total height and mount only the visible rows plus overscan, so DOM size stays constant. *Follow-up:* measure success.
2. How do you pick overscan? *Hint:* Choose enough rows to cover the fastest expected fling between frames; too little flashes blank, too much wastes nodes. *Follow-up:* How would you detect blanking in a real browser?
3. How do you handle variable row heights, and what are the pitfalls? *Hint:* Estimate a height, measure rendered rows and cache them, then correct offsets; the pitfall is scroll jumps when estimates change. *Follow-up:* How do you stop the scrollbar jumping as measurements land?
4. What keyboard and screen reader problems does virtualization cause? *Hint:* Offscreen rows do not exist for find-in-page or assistive tech, so you need focus management plus aria-rowcount and index hints. *Follow-up:* How do you keep find-in-page useful for a log viewer?
5. How does scrollToIndex work when row heights are only estimated? *Hint:* Compute an offset from measured heights plus estimates for the rest, scroll there, then re-measure and correct after render. *Follow-up:* What do you show while the correction settles?
6. What changes when you virtualize a horizontal matrix or grid? *Hint:* You window columns as well as rows, so the visible range becomes a rectangle and both axes need spacers and overscan. *Follow-up:* How do sticky headers and frozen columns complicate it?
7. When is pagination a better choice than virtualization? *Hint:* When shareable row URLs, SEO, find-in-page or accessibility matter more than continuous scrolling, pages are simpler and break less often. *Follow-up:* Could you combine pages with virtualization inside each page?
8. How do property tests catch off-by-one windows? *Hint:* Generate random scroll positions with a seeded RNG and assert every visible index falls inside start to end. *Follow-up:* Which invariant would catch an overscan bug at the end of the list?

## Red flags

- Rendering 50k DOM nodes "for simplicity"
- Overscan 0 causing blank flashes on fast fling
- Ignoring a11y for virtualized widgets
- Using the array index as the row key while rows insert or reorder above the window

## Challenges

1. **`virtualizeVariable`**: estimate + measured heights.
2. **`virtualizeGrid`**: window rows and columns.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/11-virtualized-list).

## Go further

- Sticky headers inside virtual lists
- [Chapter 12](../12-infinite-scroll/) infinite scroll + [chapter 04](../04-layout-thrashing/) layout thrashing
