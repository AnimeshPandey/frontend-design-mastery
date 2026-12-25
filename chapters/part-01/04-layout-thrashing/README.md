# 04 · Layout Thrashing

> Level: L3 · Part 1 · Builds on: 03

> Interleaved DOM writes and geometry reads force layout N times; batching forces it once.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/04-layout-thrashing/). Bug cases on this topic: [rAF Throttle for Scroll Handlers](https://frontendcasebook.com/raf-throttle-scroll/), [IntersectionObserver for Lazy UI](https://frontendcasebook.com/intersection-observer-lazy/), [ResizeObserver Loop Limit](https://frontendcasebook.com/resize-observer-loop/), [content-visibility for Long Pages](https://frontendcasebook.com/content-visibility-sections/).
<!-- casebook:end -->

## The problem

A scroll or resize handler does `el.style.height = …; heights.push(el.offsetHeight)` inside a loop over hundreds of nodes. Each geometry read after a write forces the browser to **recompute layout synchronously**. That is layout thrashing: main-thread time grows with N instead of staying flat.

## How it works

![Diagram: write, then read, then layout×N](diagram.svg)

`LayoutModel` tracks dirty state:

- **write**: mutates style/DOM, marks dirty (no layout yet)
- **read**: if dirty, increments `layouts` and clears dirty (forced sync layout)
- **batched**: all writes, then all reads → one layout on the first read
- **interleaved**: write→read each iteration → N layouts

The third comparison asks what each layout costs. `frameLayout` resizes 50 rows a frame on a 5,000-node page at 2 microseconds per node. Reading and writing each row in turn forced 50 layouts of the whole page: 500 ms of layout in one frame, thirty times the 16.7 ms budget of a 60 Hz frame. Batching the writes before the reads forced 1 layout, 10 ms. Keeping the interleaved code but giving each fixed-size row `contain: strict` made each row its own layout root, so the 50 forced layouts touched 25 nodes each: 2.5 ms. Taking sizes from `ResizeObserver`, which reports after the frame's normal layout and before paint, forced none at all; any writes its callback makes cost another layout pass before that frame paints.

On long pages, CSS containment and `content-visibility: auto` limit how far a change spreads and skip rendering work for off-screen sections. `contain: layout paint` isolates a box's inner layout, but only size containment, as in `contain: strict`, stops a change inside from resizing the box.

## The code

- [`LayoutModel`](layout-thrashing.ts): `read` / `write` / `forceLayout` / `stats`
- [`interleavedReadWrite`](layout-thrashing.ts) / [`batchedReadWrite`](layout-thrashing.ts)

## Run it

```bash
npx tsx chapters/part-01/04-layout-thrashing/demo.ts
npx vitest run 04-layout-thrashing
```

<!-- demo-output:start -->
```text
SIMULATION: 500 DOM write/read pairs on a LayoutModel
[1/3] Forced layouts: interleaved vs batched
strategy                          writes  reads  layouts
--------------------------------  ------  -----  -------
interleaved (write→read each)     500     500    500
batched (all writes, then reads)  500     500    1
[2/3] What changed
  Interleaving forced a synchronous layout on every iteration.
  Batching dirtied once; the first read paid a single layout.
[3/3] Resizing 50 rows a frame on a 5,000-node page: what each layout costs
measuring                                            forced layouts  nodes laid out  layout ms per frame
---------------------------------------------------  --------------  --------------  -------------------
read and write each row in turn                      50              250000          500
all writes, then all reads                           1               5000            10
in turn, rows with contain: strict and a fixed size  50              1250            2.5
sizes from ResizeObserver after the frame's layout   0               5000            10

RESULT: interleaved 500 layouts; batched 1 layout.
        Same 500 writes and reads — order decides whether you thrash.
        resizing 50 rows a frame: interleaved 500 ms of layout, batched 10, interleaved inside contained rows 2.5, sizes from ResizeObserver 10 with 0 forced layouts; the frame budget is 16.7 ms.
```
<!-- demo-output:end -->

**Experiment:** Call `read()` once before the interleaved loop. Does the layout count change?

## Trade-offs

| | Interleaved | Batched reads/writes | transform/opacity |
|---|---|---|---|
| Correctness | Easy to write accidentally | Requires discipline / helpers | Avoids layout for animations |
| Cost | O(N) forced layouts | O(1) forced layout | Compositor-friendly |
| Limits | Scroll handlers thrash hard | Still need accurate geometry | Cannot replace all layout reads |

Batching fixes the count of layouts; containment fixes the size of each one. On a large page you usually need both, and code you cannot reorder, such as a third-party widget, is safest inside a contained box.

**Model limits:** one dirty flag for the whole page and a count of forced layouts; the frame comparison charges a fixed 2 microseconds per node, treats every contained fixed-size row as a layout root, and ignores style recalculation, paint and the extra layout pass that writes in a ResizeObserver callback cause.

## How it's done in production

- Paul Irish on [layout thrashing](https://gist.github.com/paulirish/5d52fb081b3570c81e3a)
- Prefer `transform` / `opacity` for animations; `ResizeObserver` over polling
- React does **not** automatically prevent thrashing in your effects
- web.dev [Avoid large, complex layouts and layout thrashing](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing): the canonical write-up
- MDN [`ResizeObserver`](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver): measure without polling geometry
- MDN [CSS `contain`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/contain): fence a subtree so layout stays local

## Interview angle

1. What is layout thrashing? Show a 3-line example. *Hint:* Writing a height and then reading `offsetHeight` in a loop forces a layout on each read: 500 write and read pairs caused 500 layouts, batched 1. *Follow-up:* How do you fix it without changing the result?
2. Why does reading `offsetHeight` after a write force layout? *Hint:* The browser must return current geometry, so it lays out immediately instead of at the next frame. *Follow-up:* Which other properties and methods force the same flush?
3. Why does thrashing get worse as the page grows? *Hint:* Each forced layout covers the dirty page: 50 rows on a 5,000-node page cost 500 ms of layout in one frame. *Follow-up:* How would you find the page's node count in production?
4. When does CSS containment help even if the code still interleaves? *Hint:* A fixed-size row with `contain: strict` is its own layout root: the same 50 forced layouts cost 2.5 ms. *Follow-up:* What goes wrong with size containment on content whose height changes?
5. When would you use ResizeObserver instead of reading sizes yourself? *Hint:* It reports after the frame's normal layout and before paint, so it forced 0 layouts, and writes in its callback are laid out again in the same frame. *Follow-up:* What happens if the callback resizes the element it observes?
6. How would you structure a scroll-linked animation to avoid thrashing? *Hint:* Read scroll position once per frame in requestAnimationFrame, then write with transform. *Follow-up:* Why not read inside the scroll event itself?
7. Does React prevent thrashing for you? *Hint:* No: React batches its own DOM writes, but effects and refs can still interleave reads and writes. *Follow-up:* Where would you put measurement code in a component?
8. How do you find thrashing in the Performance panel? *Hint:* Look for repeated Layout blocks with a forced reflow warning inside one task, and the stack frame that read geometry. *Follow-up:* How would you catch it in CI before users do?

## Red flags

- Reading `offsetHeight` in a scroll handler per item
- Measuring in the same loop that mutates styles
- Ignoring forced-reflow warnings (red triangles on Layout events) in the Performance panel
- Animating top/left or width instead of transform and opacity

## Challenges

1. **`BatchedLayoutScheduler`**: coalesce writes before a flush read.
2. **`detectThrash`**: flag interleaved read/write sequences.

```bash
npx vitest run --config vitest.challenges.config.ts 04-layout-thrashing
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-01/04-layout-thrashing).

## Go further

- Firefox Profiler reflow markers / Chrome Performance panel Layout events
- [Chapter 11](../../part-03/11-virtualized-list/) virtualization reduces DOM size (less layout work)
- [Chapter 05](../05-long-tasks-and-yield/) long tasks: thrashing often shows up as long tasks
