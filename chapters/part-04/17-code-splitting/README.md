# 17 · Code Splitting

> Level: L3 · Part 4 · Builds on: 03

> Lazy route bytes stay out of the entry download; preload shrinks wait.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/17-code-splitting/). Bug cases on this topic: [Bundle Budgets as CI Gates (Not Slide Decks)](https://frontendcasebook.com/bundle-budget-ci-gate/), [Shared Chunks Across 12 Packages in a Monorepo](https://frontendcasebook.com/monorepo-shared-chunk/), [Bundle Analyzer: Find the Chunk](https://frontendcasebook.com/bundle-analyzer-chunk/).
<!-- casebook:end -->

## The problem

A single 2 MB entry JS pays for admin settings on the home page. **Route-level splitting** keeps lazy modules out of the initial set. Navigating cold waits for the chunk; **preload** overlaps download with idle time.

## How it works

![Diagram: route, then lazy chunk, then preload](diagram.svg)

- `BundleGraph` tracks module bytes, routes, and lazy edges.
- `initialBytes` sums only non-lazy entry modules.
- `preload(id, atMs)` starts a fake download clock.
- `navigate` wait ≈ remaining bytes / bandwidth.

Lazy edges point at modules that load on demand, so the initial set is the entry plus its eager imports. A preload starts the fake download early, and navigation then waits only for the bytes that have not yet arrived.

The third comparison asks which chunks to fetch ahead of time. `sessions` gives 400 visitors 6 navigations each across 10 route chunks of 40 to 160 KB on slow 4G (0.2 KB/ms, 150 ms round trip), with 5 in 9 navigations going to the route analytics would predict. Without prefetching, a navigation waited 466 ms on average and 950 ms at p95. Prefetching every route once the first page went idle cut the wait to 3 ms but downloaded 400 KB per session that nobody used, a real cost on a metered plan. Prefetching on hover or touchstart started each download a few hundred ms early: 228 ms on average, for 70 KB of waste from links hovered and not clicked. Prefetching the single most likely next route waited 175 ms for 135 KB.

## The code

- [`createBundleGraph`](code-splitting.ts)

## Run it

```bash
npx tsx chapters/part-04/17-code-splitting/demo.ts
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
[3/3] 400 sessions of 6 navigations across 10 route chunks on slow 4G
prefetching                                       mean wait ms  p95 wait ms  KB fetched and never used, per session
------------------------------------------------  ------------  -----------  --------------------------------------
no prefetch                                       466           950          0
prefetch every route once the first page is idle  3             0            400
prefetch a route on hover or touchstart           228           644          70
prefetch the most likely next route               175           750          135

RESULT: initial 60 B (no lazy); cold wait 8 ms; preload wait 0 ms.
        Lazy routes stay out of the entry set; preload shrinks navigation wait.
        6 navigations per session: no prefetch waited 466 ms on average (p95 950); prefetching everything 3 ms but wasted 400 KB; on hover 228 ms and 70 KB; the likely next route 175 ms and 135 KB.
```
<!-- demo-output:end -->

## Trade-offs

| | Split by route | One bundle |
|---|---|---|
| First load | Smaller | Larger |
| Navigation | May wait on chunk | Instant JS |
| Shared deps | Duplicated unless the bundler extracts a shared chunk | Each module included once |

Splitting trades a smaller first load for a possible wait on navigation, which preload recovers at the cost of speculative bytes. Too many tiny chunks add request overhead, so split along routes and heavy widgets, not every component.

Prefetching trades bytes for waiting. Fetch everything only when the app is small and the connection unmetered; otherwise combine a likely-next prefetch with hover intent, and skip both when the browser reports Save-Data.

**Model limits:** a fixed module graph, constant bandwidth and no parse or execute cost; it omits multiplexing and caching between visits, and treats each module as its own chunk, so shared code is never duplicated. The prefetch comparison gives each download the full bandwidth, invents the navigation pattern and hover timing, and counts waste within one session.

## How it's done in production

- webpack [Code splitting guide](https://webpack.js.org/guides/code-splitting/): entry points, dynamic `import()` and `SplitChunksPlugin`
- Vite [features: build optimizations](https://vite.dev/guide/features.html#build-optimizations): `modulepreload` for the entry chunk's imports, and an async chunk's common chunks fetched alongside it, out of the box
- MDN [`import()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import): the language feature bundlers split on
- web.dev [Performance budgets 101](https://web.dev/articles/performance-budgets-101): turning bundle size into a CI gate

## Interview angle

1. How would you split a mid-size single-page app into chunks? *Hint:* Split by route first and keep the entry to the shell and router: the demo's entry was 60 bytes, with 200 bytes of routes loaded lazily. *Follow-up:* What belongs on the critical path?
2. How do preload and prefetch differ? *Hint:* Preload fetches what the page needs soon at its type's default priority; prefetch fetches a probable next navigation at the lowest priority. The demo's preload cut a cold 8 ms wait to 0. *Follow-up:* Which one risks wasting bandwidth on mobile?
3. Should you prefetch every route? *Hint:* It cut the mean wait from 466 ms to 3 ms but downloaded 400 KB per session that nobody used. *Follow-up:* When is that a good trade?
4. How does prefetching on hover compare? *Hint:* The gap between hover and click brought the mean wait to 228 ms for 70 KB of waste. *Follow-up:* What replaces hover on touch screens?
5. When is predicting the next route worth it? *Hint:* When analytics show a dominant path: the likely-next prefetch waited 175 ms on average for 135 KB. *Follow-up:* How would you keep the prediction from going stale?
6. What causes a shared dependency to be duplicated across chunks? *Hint:* A library imported by two lazy chunks is bundled into both unless the bundler extracts a shared chunk (challenge 1). *Follow-up:* How do you check it is counted once?
7. How do you enforce a bundle budget in CI? *Hint:* Fail the build when the entry or a route's compressed size passes a set limit. *Follow-up:* Where would you set the first number?
8. How does code splitting interact with server rendering? *Hint:* The HTML needs the chunks the client hydrates, so preload them with the HTML or hydrate on demand; until a chunk arrives, React 18 and later keep that part's server HTML, but it is not interactive. *Follow-up:* What breaks if a hydrating component's chunk is missing?

## Red flags

- One 2MB SPA entry
- No preload for likely next route
- Duplicating large shared libs
- Ignoring waterfall of nested lazy imports

## Challenges

1. **`createBundleGraphWithShared`**: attribute a shared module's bytes once, to the first route that loads it, so the second route downloads only its own chunk.
2. **`createVisibleImport`**: start the download when a sentinel becomes visible, through `onVisible(nowMs)`.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-04/17-code-splitting).

## Go further

- [Chapter 07](../../part-02/07-request-waterfalls/) request waterfalls, including data that waits for route code
- [Chapter 25](../../part-06/25-client-routing/) routing loaders
