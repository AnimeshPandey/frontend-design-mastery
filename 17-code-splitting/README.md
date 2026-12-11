# 17 · Code Splitting

> Level: L3 · Part 4 · Builds on: 03

> Lazy route bytes stay out of the entry download; preload shrinks wait.

## The problem

A single 2 MB entry JS pays for admin settings on the home page. **Route-level splitting** keeps lazy modules out of the initial set. Navigating cold waits for the chunk; **preload** overlaps download with idle time.

## How it works

![Diagram](../assets/17-code-splitting.svg)

- `BundleGraph` tracks module bytes, routes, and lazy edges.
- `initialBytes` sums only non-lazy entry modules.
- `preload(id, atMs)` starts a fake download clock.
- `navigate` wait ≈ remaining bytes / bandwidth.

Lazy edges point at modules that load on demand, so the initial set is the entry plus its eager imports. A preload starts the fake download early, and navigation then waits only for the bytes that have not yet arrived.

## The code

- [`createBundleGraph`](code-splitting.ts)

## Run it

```bash
npx tsx 17-code-splitting/demo.ts
npx vitest run 17-code-splitting
```

<!-- demo-output:start -->
```text
SIMULATION: SPA bundles — entry vs lazy settings route
[1/3] Initial download excludes lazy route bytes
set             bytes  modules       
--------------  -----  --------------
initial (home)  60     app,home      
lazy modules    200    settings,admin
[2/3] Navigate to settings: cold vs preloaded
strategy               wait ms  downloaded bytes
---------------------  -------  ----------------
no preload             8        80              
preload 50 ms earlier  0        0               
[3/3] What the numbers mean
  Preload overlaps chunk download with idle time; wait ≈ remaining bytes / bandwidth.

RESULT: initial 60 B (no lazy); cold wait 8 ms; preload wait 0 ms.
        Lazy routes stay out of the entry set; preload shrinks navigation wait.
```
<!-- demo-output:end -->

## Trade-offs

| | Split by route | One bundle |
|---|---|---|
| First load | Smaller | Larger |
| Navigation | May wait on chunk | Instant JS |
| Shared deps | Need careful attribution | Duplicated risk if misconfigured |

Splitting trades a smaller first load for a possible wait on navigation, which preload recovers at the cost of speculative bytes. Too many tiny chunks add request and parse overhead, so split along routes and heavy widgets, not every component.

**Model limits:** a fixed module graph, constant bandwidth and no parse or execute cost; it omits multiplexing, caching between visits and shared chunks.

## How it's done in production

- Vite/webpack code splitting guides
- web.dev loading performance
- `<link rel=modulepreload>` / framework router preload
- webpack [Code splitting guide](https://webpack.js.org/guides/code-splitting/) — entry points, dynamic `import()` and `SplitChunksPlugin`
- Vite [features: dynamic import](https://vite.dev/guide/features.html) — route-level chunks and `modulepreload` out of the box
- MDN [`import()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import) — the language feature every bundler splits on
- web.dev [Performance budgets 101](https://web.dev/articles/performance-budgets-101) — turning bundle size into a CI gate

## Interview angle

1. How would you split a mid-size single-page app into chunks? *Hint:* Split by route first, keep the entry to the shell plus router, lazy-load heavy routes and widgets, and preload the likely next route. *Follow-up:* What belongs on the critical path?
2. How do preload and prefetch differ for next-page JavaScript? *Hint:* Preload fetches a chunk needed soon at high priority and prefetch fetches for a probable navigation at idle priority; the demo's preload wait drops from 8 ms to 0. *Follow-up:* Which one risks wasting bandwidth on mobile?
3. What causes shared dependency duplication across chunks, and how do you fix it? *Hint:* A library imported by two lazy chunks is bundled into both unless the bundler extracts a shared chunk, which is then downloaded once. *Follow-up:* How do you check that a shared chunk is attributed once?
4. When would you import a module only once it becomes visible? *Hint:* For heavy widgets below the fold, start the import when an IntersectionObserver sentinel becomes visible. *Follow-up:* What do you show while the chunk loads?
5. How do you enforce a bundle budget in CI? *Hint:* Fail the build when the entry or a per-route gzip size exceeds a set limit, using a size checker in the pipeline. *Follow-up:* Where would you set the first budget number?
6. How does code splitting interact with SSR and hydration? *Hint:* Server HTML needs the same chunks the client hydrates, so lazy components must be preloaded or hydrated on demand to avoid a fallback flash. *Follow-up:* What goes wrong if a hydrating component's chunk is not loaded yet?
7. When do microfrontends beat lazy-loaded routes? *Hint:* Microfrontends help when teams must deploy independently, at the price of duplicated runtime and coordination, while lazy routes keep one build. *Follow-up:* What is the runtime cost of shipping two copies of a framework?
8. How do you measure the before and after of a split in a lab? *Hint:* Compare initial bytes, route navigation wait and LCP before and after, using the same throttled profile. *Follow-up:* Which lab metric would you not trust here?

## Red flags

- One 2MB SPA entry
- No preload for likely next route
- Duplicating large shared libs
- Ignoring waterfall of nested lazy imports

## Challenges

1. **`createBundleGraphWithShared`** — attribute a shared module's bytes once, so the second route downloads only its own chunk.
2. **`createVisibleImport`** — start the download when a sentinel becomes visible, through `onVisible(nowMs)`.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/17-code-splitting).

## Go further

- Chapter 07 waterfalls of JS
- Chapter 25 routing loaders
