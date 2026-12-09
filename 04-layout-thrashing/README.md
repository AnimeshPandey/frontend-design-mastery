# 04 · Layout Thrashing

> Interleaved DOM writes and geometry reads force layout N times; batching forces it once.

## The problem

A scroll or resize handler does `el.style.height = …; heights.push(el.offsetHeight)` inside a loop over hundreds of nodes. Each geometry read after a write forces the browser to **recompute layout synchronously**. That is layout thrashing — main-thread time scales with N instead of 1.

## How it works

![Diagram](../assets/04-layout-thrashing.svg)

`LayoutModel` tracks dirty state:

- **write** — mutates style/DOM, marks dirty (no layout yet)
- **read** — if dirty, increments `layouts` and clears dirty (forced sync layout)
- **batched** — all writes, then all reads → one layout on the first read
- **interleaved** — write→read each iteration → N layouts

## The code

- [`LayoutModel`](layout-thrashing.ts) — `read` / `write` / `forceLayout` / `stats`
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

## How it's done in production

- Paul Irish on [layout thrashing](https://gist.github.com/paulirish/5d52fb081b3570c81e3a)
- Prefer `transform` / `opacity` for animations; `ResizeObserver` over polling
- React does **not** automatically prevent thrashing in your effects

## Interview angle

1. What is layout thrashing? Show a 3-line example. *Follow-up:* How do you fix it?
2. Why does reading `offsetHeight` after writes flush layout?
3. How would you structure a scroll-linked animation to avoid thrash?
4. When is `transform`/`opacity` preferable to top/left?
5. How do you detect thrashing in Performance panel?
6. Does React automatically prevent thrashing? Why/why not?
7. How does virtualization interact with layout cost?
8. What is CSS `contain` and when does it help?

## Red flags

- Reading `offsetHeight` in a scroll handler per item
- Measuring in the same loop that mutates styles
- Ignoring forced-layout yellow flags in Performance

## Challenges

1. **`BatchedLayoutScheduler`** — coalesce writes before a flush read.
2. **`detectThrash`** — flag interleaved read/write sequences.

```bash
npx vitest run --config vitest.challenges.config.ts 04-layout-thrashing
```

## Go further

- Firefox / Chrome layout logging
- Chapter 11 virtualization reduces DOM size (less layout work)
- Chapter 05 long tasks — thrashing often shows up as long tasks
