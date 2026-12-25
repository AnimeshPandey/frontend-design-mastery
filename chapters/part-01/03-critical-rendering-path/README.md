# 03 · Critical Rendering Path

> Level: L3 · Part 1 · Builds on: 02

> Bytes → DOM/CSSOM → render tree → first paint; measure what actually blocks FCP.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/03-critical-rendering-path/). Bug cases on this topic: [Critical CSS on Static Sites](https://frontendcasebook.com/critical-css-myth/), [Third-Party Scripts and Main Thread](https://frontendcasebook.com/defer-third-party/).
<!-- casebook:end -->

## The problem

A page "feels slow" even though the HTML arrived quickly. Often render-blocking CSS (or blocking scripts in `<head>`) postpones first paint. Without a model of the **critical rendering path**, teams ship giant CSS bundles and guess at LCP/FCP fixes.

## How it works

![Diagram: HTML, then CSS block, then paint](diagram.svg)

The model follows simplified, deterministic rules:

1. HTML parse advances over time; blocking JS pauses the parser.
2. All CSS here is render-blocking, so FCP waits until the CSSOM is ready.
3. `async` scripts do not delay parse/FCP; `defer` runs after parse and does not own FCP.

`simulateCrp(resources)` returns a paint timeline with `fcpMs` and parse milestones.

The third comparison adds a network. `firstPaint` charges a new origin four round trips (DNS, TCP, TLS and the request) and then the transfer time, and paints when the HTML and every blocking resource have arrived. On slow 4G (150 ms round trips, 1.6 Mbps), one 180 KB stylesheet for the whole site painted at 1650 ms; a 40 KB stylesheet per route at 950 ms; 14 KB of critical CSS inlined into the HTML at 820 ms, with no second request at all. A synchronous 90 KB third-party script in the head, such as a tag manager, took it back to 1800 ms: its own origin's handshakes, the download and 150 ms of running all sit in front of first paint. On fast 4G (40 ms round trips, 10 Mbps) the same plans painted at 344, 232, 195 and 542 ms, so the order holds but the gaps are roughly three to six times smaller.

## The code

- [`simulateCrp`](critical-rendering-path.ts): resources in → timeline + FCP

## Run it

```bash
npx tsx chapters/part-01/03-critical-rendering-path/demo.ts
npx vitest run 03-critical-rendering-path
```

<!-- demo-output:start -->
```text
SIMULATION: HTML 100 ms parse; CSS and script modes compared
[1/3] First paint under three resource graphs
scenario                        FCP ms  parse end
------------------------------  ------  ---------
blocking CSS 200 ms + async JS  210     100
no CSS, async JS only           100     100
CSS 80 ms + defer JS 150 ms     100     100
[2/3] What changed
  Blocking CSS pushed FCP to the CSS finish time, not HTML parse end.
  Async JS did not delay FCP; defer runs after parse and does not own FCP.
[3/3] First paint by how CSS is delivered, on two networks
CSS delivery                                                      first paint on fast 4G (ms)  first paint on slow 4G (ms)
----------------------------------------------------------------  ---------------------------  ---------------------------
one 180 KB stylesheet for the whole site                          344                          1650
a 40 KB stylesheet per route                                      232                          950
14 KB of critical CSS inlined, the rest loaded later              195                          820
inlined, plus a synchronous 90 KB third-party script in the head  542                          1800

RESULT: blocking CSS → FCP 210 ms; without CSS → FCP 100 ms.
        CSS delays first paint; async scripts do not.
        on slow 4G one 180 KB stylesheet painted at 1650 ms, a 40 KB stylesheet per route 950, inlined critical CSS 820; a synchronous third-party script in the head took it back to 1800 ms.
```
<!-- demo-output:end -->

**Experiment:** Move CSS `startMs` later. Does FCP track CSS end or parse end?

## Trade-offs

| | Blocking CSS | Inline critical CSS | async JS |
|---|---|---|---|
| First paint | Delayed until CSSOM | Faster FCP if small | Not render-blocking |
| Risk | Huge shared bundles | Duplication / cache miss | FOUC if CSS missing |
| Fit | Shared design system | Above-the-fold only | Analytics, non-critical |

In the demo, a synchronous script from another origin in the head cost more than any stylesheet choice: it adds a connection and blocks the parser. Load third-party tags `async`, after first paint, or from your own origin.

**Model limits:** a fixed timeline in which all CSS blocks rendering and a blocking script pauses the parser; it omits the preload scanner, network contention, fetch priorities, web fonts and the cost of building the render tree; the network comparison uses fixed round trips and bandwidth with no TCP slow start, no connection reuse across origins and no bandwidth sharing between parallel requests.

## How it's done in production

- [web.dev: Critical rendering path](https://web.dev/articles/critical-rendering-path)
- Chrome DevTools Performance / Coverage for unused CSS
- HTTP/2+ multiplexing helps download, not "CSS stopped being render-blocking"
- MDN [Critical rendering path](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/Critical_rendering_path): the pipeline step by step, from DOM and CSSOM to layout and paint
- web.dev [Preload critical assets](https://web.dev/articles/preload-critical-assets): when preload helps and when it steals bandwidth
- web.dev [Defer non-critical CSS](https://web.dev/articles/defer-non-critical-css): the inline-critical-CSS pattern

## Interview angle

1. Walk from HTML bytes to first paint. *Hint:* HTML becomes the DOM and CSS the CSSOM; they combine into a render tree, then layout and paint; blocking CSS 200 ms moved first paint from 100 to 210 ms. *Follow-up:* What does CSS block, and what does it not?
2. Which script mode suits analytics, and which suits the app bootstrap? *Hint:* Async did not delay first paint in the demo; defer runs after parsing in order; a synchronous script pauses the parser. *Follow-up:* What breaks if two async scripts depend on each other?
3. Why can a single shared stylesheet hurt a slow network more than a fast one? *Hint:* On slow 4G one 180 KB stylesheet painted at 1650 ms against 950 ms for a 40 KB per-route file; on fast 4G the gap was 344 against 232. *Follow-up:* What does splitting CSS by route cost on navigation?
4. When is inlining critical CSS worth it? *Hint:* It removes a blocking request: 14 KB inlined painted at 820 ms on slow 4G. *Follow-up:* What do you lose on repeat visits compared with a cached stylesheet?
5. Why can a tag manager in the head undo your CSS work? *Hint:* A synchronous third-party script needs its own connection and blocks the parser: first paint went from 820 back to 1800 ms. *Follow-up:* How would you load it instead?
6. How do preload and prefetch differ? *Hint:* Preload fetches something this page needs early, at its type's default priority; prefetch fetches for a likely next navigation at low priority. *Follow-up:* Which one can steal bandwidth from the LCP image?
7. How do you find the critical path in DevTools? *Hint:* In the Performance panel, find when each blocking stylesheet and script finished and when the FCP marker fired. *Follow-up:* How would you test it on a slow network profile?
8. How do web fonts delay text, and what does `font-display` change? *Hint:* With `block`, text stays invisible until the font arrives or about 3 s pass; `swap` paints a fallback first and `optional` keeps the fallback if the font is late (challenge 2 compares block with swap). *Follow-up:* When is `font-display: optional` the right choice?

## Red flags

- Giant blocking bundles in `<head>` without measurement
- Treating async scripts as a cure for CSS-bound FCP
- Ignoring font-blocking phases for text-heavy LCP
- Preloading everything, so the LCP resource competes with the rest for bandwidth

## Challenges

1. **`simulateCrpWithPreload`**: preload discovery starts CSS earlier.
2. **`simulateFontBlocking`**: swap vs block font paint times.

```bash
npx vitest run --config vitest.challenges.config.ts 03-critical-rendering-path
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-01/03-critical-rendering-path).

## Go further

- Resource hints (`preconnect`, `preload`)
- [Chapter 17](../../part-04/17-code-splitting/) code-splitting and [chapter 18](../../part-04/18-images-and-cls/) images/CLS
