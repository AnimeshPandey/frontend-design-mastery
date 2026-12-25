# 11 · Virtualized List

> Level: L3 · Part 3 · Builds on: 04

> Render tens of thousands of rows without mounting tens of thousands of DOM nodes.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/11-virtualized-list/). Bug cases on this topic: [Dense Tables: Virtualize or Paginate](https://frontendcasebook.com/data-table-virtual-scroll/), [Virtualize vs Paginate Dense Tables](https://frontendcasebook.com/virtualize-or-paginate/).
<!-- casebook:end -->

## The problem

A feed, log viewer, or spreadsheet has 50,000 rows. Mounting one DOM node per row makes style/layout work scale with dataset size, which slows the page's response to input, and raises memory use ([Chrome: Optimize DOM size](https://developer.chrome.com/docs/performance/insights/dom-size)). **Windowing** (virtualization) mounts only the rows that intersect the viewport, plus a small **overscan** buffer.

## How it works

![Diagram: 50k rows, then viewport, then 24 nodes](diagram.svg)

Given `rowHeight`, `viewportHeight`, and `scrollTop`:

1. `totalHeight = rowCount * rowHeight`: keeps the scrollbar honest via a spacer.
2. `start` / `end`: indices of rows to mount (visible range ± overscan).
3. `offsetY = start * rowHeight`: translate the window so rows sit in the right place.

Property: for any scroll position, every actually visible index lies inside `[start, end)`.

The third comparison asks how much overscan a fling needs. While scrolling, the rows painted in a frame were chosen from the previous frame's position, so rows the list moved past in between show as blank. `fling` starts at 160 px a frame (9,600 px/s at 60 Hz) and slows by 5% a frame. With no overscan, 49 of 99 frames showed blank rows, up to 5 at once. Overscan 3 cut that to 5 frames and at most 2 rows. Overscan 10 each way removed blanking and mounted 37.5 rows on average; 10 rows ahead in the scroll direction and 1 behind did the same with 28.7.

## The code

- [`virtualize`](virtualized-list.ts): pure function, easy to property-test

## Run it

```bash
npx tsx chapters/part-03/11-virtualized-list/demo.ts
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
virtualized       20000      24
[2/3] Window math
  At scrollTop=20000: start=552 end=576 offsetY=19872
  totalHeight=1800000 (spacer keeps the scrollbar honest)
[3/3] A fling at 9,600 px/s slowing by 5% a frame: rows mounted against blank rows
overscan                                    rows mounted  frames with blank rows  worst blank rows in a frame
------------------------------------------  ------------  ----------------------  ---------------------------
overscan 0                                  17.7          49 of 99                5
overscan 3 each way                         23.6          5 of 99                 2
overscan 10 each way                        37.5          0 of 99                 0
10 ahead in the scroll direction, 1 behind  28.7          0 of 99                 0

RESULT: naive 50000 nodes; virtualized 24 nodes at mid-list (overscan 3).
        50,000 rows stay scrollable without mounting 50,000 DOM nodes.
        in a fling, overscan 0 showed blank rows in 49 of 99 frames; overscan 3 in 5 with up to 2 rows; overscan 10 in 0 with 37.5 rows mounted; 10 ahead and 1 behind also 0 with 28.7.
```
<!-- demo-output:end -->

## Trade-offs

| | Virtualize | Paginate |
|---|---|---|
| Scroll feel | Continuous | Chunked |
| Find-in-page / a11y | Harder: only a window of rows is in the DOM | Easier per page |
| Variable heights | Needs measurement cache | Simpler |

Virtualization trades DOM weight for bookkeeping: scroll maths, measured heights, focus handling and find-in-page workarounds. Measure first: Chrome's [DOM size insight](https://developer.chrome.com/docs/performance/insights/dom-size#how_to_pass_this_insight) only fails a page when a large layout or style recalculation takes over 40 ms. If none does, virtualizing is usually premature; if one does, the demo's drop from 50,000 nodes to 24 is the argument.

Overscan should cover how far the list moves in one frame, and mostly ahead of the scroll, since rows behind it have already been seen. Faster flings and slower row rendering both raise the number.

**Model limits:** fixed row heights and one scroll position; it omits variable or measured heights, scroll anchoring, sticky headers and the cost of mounting each row. The fling assumes the window lags exactly one frame and that every mounted row renders within that frame.

## How it's done in production

- [TanStack Virtual](https://tanstack.com/virtual/latest) / react-window ideas
- ARIA grid/list patterns still need a keyboard model (chapter 14)
- Prefer pagination when SEO or shareable row URLs matter more than infinite canvas
- [react-window](https://github.com/bvaughn/react-window): `List` and `Grid` components that window rows of fixed, per-row or measured height
- MDN [`content-visibility`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/content-visibility): browser-native skipping of offscreen rendering work
- web.dev [Virtualize large lists with react-window](https://web.dev/articles/virtualize-long-lists-react-window): windowing and overscan explained, written in 2019 for react-window's older v1 API

## Interview angle

1. What DOM strategy would you use for a 100k-row feed? *Hint:* Window it with a spacer for the full height: 50,000 rows needed 24 nodes mid-list with overscan 3. *Follow-up:* How would you measure success in production?
2. How do you pick overscan? *Hint:* Cover the distance the list moves in one frame: in a fling, overscan 3 still blanked 5 of 99 frames and overscan 10 blanked none. *Follow-up:* How would you detect blanking in a real browser?
3. Why put overscan ahead of the scroll direction? *Hint:* Rows behind have been seen already: 10 ahead and 1 behind matched 10 each way with 28.7 rows mounted instead of 37.5. *Follow-up:* What happens when the user reverses direction?
4. Why do blank rows appear if the window maths is right? *Hint:* The painted frame uses the window chosen at the previous scroll position, so a fast fling outruns it: overscan 0 blanked 49 of 99 frames. *Follow-up:* How would you shorten that lag?
5. How do you handle variable row heights? *Hint:* Estimate, measure rendered rows, cache the heights and correct offsets; the pitfall is the scroll position jumping as estimates change (challenge 1). *Follow-up:* How do you stop the scrollbar jumping as measurements land?
6. What keyboard and screen reader problems does virtualization cause? *Hint:* Rows outside the window do not exist for find-in-page or assistive tech, so you need focus management plus `aria-rowcount` and `aria-rowindex` on a grid, or `aria-setsize` and `aria-posinset` on a list. *Follow-up:* How do you keep find-in-page useful for a log viewer?
7. When is pagination a better choice than virtualization? *Hint:* When shareable row URLs, SEO, find-in-page or accessibility matter more than continuous scrolling. *Follow-up:* Could you virtualize inside each page?
8. How do property tests catch off-by-one windows? *Hint:* Generate scroll positions with a seeded RNG and assert every visible index lies inside start to end. *Follow-up:* Which invariant catches an overscan bug at the end of the list?

## Red flags

- Rendering 50k DOM nodes "for simplicity"
- Overscan 0 causing blank flashes on fast fling
- Ignoring a11y for virtualized widgets
- Using the array index as the row key while rows insert or reorder above the window

## Challenges

1. **`virtualizeVariable`**: estimate + measured heights.
2. **`virtualizeGrid`**: window rows and columns.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/11-virtualized-list).

## Go further

- Sticky headers inside virtual lists
- [Chapter 12](../12-infinite-scroll/) infinite scroll + [chapter 04](../../part-01/04-layout-thrashing/) layout thrashing
