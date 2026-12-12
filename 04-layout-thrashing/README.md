# 04 · Layout Thrashing

> Level: L3 · Part 1 · Builds on: 03

> Interleaved DOM writes and geometry reads force layout N times; batching forces it once.

## The problem

A scroll or resize handler does `el.style.height = …; heights.push(el.offsetHeight)` inside a loop over hundreds of nodes. Each geometry read after a write forces the browser to **recompute layout synchronously**. That is layout thrashing: main-thread time grows with N instead of staying flat.

## How it works

![Diagram](../assets/04-layout-thrashing.svg)

`LayoutModel` tracks dirty state:

- **write**: mutates style/DOM, marks dirty (no layout yet)
- **read**: if dirty, increments `layouts` and clears dirty (forced sync layout)
- **batched**: all writes, then all reads → one layout on the first read
- **interleaved**: write→read each iteration → N layouts

On long pages, CSS containment (`contain: layout paint`) and `content-visibility: auto` stop a change from spreading past its container and skip rendering work for off-screen sections.

## The code

- [`LayoutModel`](layout-thrashing.ts): `read` / `write` / `forceLayout` / `stats`
- [`interleavedReadWrite`](layout-thrashing.ts) / [`batchedReadWrite`](layout-thrashing.ts)

## Run it

```bash
npx tsx 04-layout-thrashing/demo.ts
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
[3/3] What the numbers mean
  Reading geometry after writes in a loop is layout thrashing.

RESULT: interleaved 500 layouts; batched 1 layout.
        Same 500 writes and reads — order decides whether you thrash.
```
<!-- demo-output:end -->

**Experiment:** Call `read()` once before the interleaved loop. Does the layout count change?

## Trade-offs

| | Interleaved | Batched reads/writes | transform/opacity |
|---|---|---|---|
| Correctness | Easy to write accidentally | Requires discipline / helpers | Avoids layout for animations |
| Cost | O(N) forced layouts | O(1) forced layout | Compositor-friendly |
| Limits | Scroll handlers thrash hard | Still need accurate geometry | Cannot replace all layout reads |

**Model limits:** one dirty flag for the whole page and a count of forced layouts; it ignores how expensive each layout is, partial layout inside containment boundaries, and style recalculation that needs no layout.

## How it's done in production

- Paul Irish on [layout thrashing](https://gist.github.com/paulirish/5d52fb081b3570c81e3a)
- Prefer `transform` / `opacity` for animations; `ResizeObserver` over polling
- React does **not** automatically prevent thrashing in your effects
- web.dev [Avoid large, complex layouts and layout thrashing](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing): the canonical write-up
- MDN [`ResizeObserver`](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver): measure without polling geometry
- MDN [CSS `contain`](https://developer.mozilla.org/en-US/docs/Web/CSS/contain): fence a subtree so layout stays local

## Interview angle

1. What is layout thrashing? Show a 3-line example. *Hint:* Interleaving style writes with geometry reads forces a synchronous layout each time, for example write height then read offsetHeight in a loop. *Follow-up:* How do you fix it?
2. Why does reading `offsetHeight` after writes flush layout? *Hint:* The browser must return up-to-date geometry, so it recalculates layout immediately instead of waiting for the next frame. *Follow-up:* Which other properties force the same flush?
3. How would you structure a scroll-linked animation to avoid thrash? *Hint:* Read scroll position once per frame inside requestAnimationFrame, then apply every write using transform. *Follow-up:* Why not read the position inside the scroll event itself?
4. When is `transform`/`opacity` preferable to top/left? *Hint:* They are compositor-friendly and skip layout, while top and left trigger layout on every frame. *Follow-up:* What does will-change cost you?
5. How do you detect thrashing in Performance panel? *Hint:* Look for repeated purple Layout blocks with a forced reflow warning inside a single task. *Follow-up:* Which stack frame points at the culprit?
6. Does React automatically prevent thrashing? Why/why not? *Hint:* No; React batches renders, but your own effects and refs can still interleave DOM reads and writes. *Follow-up:* Where would you place measurement code in a React component?
7. How does virtualization interact with layout cost? *Hint:* Fewer DOM nodes means each forced layout touches less of the tree, so both cost per layout and node count drop. *Follow-up:* Does virtualizing remove the need to batch reads and writes?
8. What is CSS `contain` and when does it help? *Hint:* contain promises that a subtree's layout and paint cannot affect the rest, so changes inside need not re-lay out the page. *Follow-up:* What is the risk of contain: size on content with dynamic height?

## Red flags

- Reading `offsetHeight` in a scroll handler per item
- Measuring in the same loop that mutates styles
- Ignoring forced-layout yellow flags in Performance
- Animating top/left or width instead of transform and opacity

## Challenges

1. **`BatchedLayoutScheduler`**: coalesce writes before a flush read.
2. **`detectThrash`**: flag interleaved read/write sequences.

```bash
npx vitest run --config vitest.challenges.config.ts 04-layout-thrashing
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/04-layout-thrashing).

## Go further

- Firefox / Chrome layout logging
- [Chapter 11](../11-virtualized-list/) virtualization reduces DOM size (less layout work)
- [Chapter 05](../05-long-tasks-and-yield/) long tasks: thrashing often shows up as long tasks
