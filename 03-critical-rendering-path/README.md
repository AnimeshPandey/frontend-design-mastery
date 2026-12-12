# 03 · Critical Rendering Path

> Level: L3 · Part 1 · Builds on: 02

> Bytes → DOM/CSSOM → render tree → first paint; measure what actually blocks FCP.

## The problem

A page "feels slow" even though the HTML arrived quickly. Often render-blocking CSS (or blocking scripts in `<head>`) postpones first paint. Without a model of the **critical rendering path**, teams ship giant CSS bundles and guess at LCP/FCP fixes.

## How it works

![Diagram](../assets/03-critical-rendering-path.svg)

Simplified, deterministic rules in this chapter:

1. HTML parse advances over time; blocking JS pauses the parser.
2. All CSS here is render-blocking, so FCP waits until the CSSOM is ready.
3. `async` scripts do not delay parse/FCP; `defer` runs after parse and does not own FCP.

`simulateCrp(resources)` returns a paint timeline with `fcpMs` and parse milestones.

## The code

- [`simulateCrp`](critical-rendering-path.ts): resources in → timeline + FCP

## Run it

```bash
npx tsx 03-critical-rendering-path/demo.ts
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
[3/3] What the numbers mean
  Render-blocking CSS sits on the critical path to first paint.

RESULT: blocking CSS → FCP 210 ms; without CSS → FCP 100 ms.
        CSS delays first paint; async scripts do not.
```
<!-- demo-output:end -->

**Experiment:** Move CSS `startMs` later. Does FCP track CSS end or parse end?

## Trade-offs

| | Blocking CSS | Inline critical CSS | async JS |
|---|---|---|---|
| First paint | Delayed until CSSOM | Faster FCP if small | Does not block FCP |
| Risk | Huge shared bundles | Duplication / cache miss | FOUC if CSS missing |
| Fit | Shared design system | Above-the-fold only | Analytics, non-critical |

**Model limits:** a fixed timeline in which all CSS blocks rendering and a blocking script pauses the parser; it omits the preload scanner, network contention, fetch priorities, web fonts and the cost of building the render tree.

## How it's done in production

- [web.dev: Critical rendering path](https://web.dev/articles/critical-rendering-path)
- Chrome DevTools Performance / Coverage for unused CSS
- HTTP/2+ multiplexing helps download, not "CSS stopped being render-blocking"
- MDN [Critical rendering path](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/Critical_rendering_path): the browser's own description of the pipeline
- web.dev [Preload critical assets](https://web.dev/articles/preload-critical-assets): when preload helps and when it steals bandwidth
- web.dev [Defer non-critical CSS](https://web.dev/articles/defer-non-critical-css): the inline-critical-CSS pattern

## Interview angle

1. Walk from HTML bytes to first paint. *Hint:* Parse HTML into the DOM and CSS into the CSSOM, combine them into a render tree, then lay out and paint; CSS blocks the render tree, not DOM building. *Follow-up:* Where does CSS block?
2. Which script loading (async, defer or blocking) suits analytics, and which suits the app bootstrap? *Hint:* Analytics is non-critical so async fits; app bootstrap that needs the DOM uses defer; blocking scripts pause the parser. *Follow-up:* What breaks if two async scripts depend on each other?
3. How do preload and prefetch differ? *Hint:* Preload fetches something this page needs at high priority; prefetch fetches for a likely future navigation at low priority. *Follow-up:* Which one risks stealing bandwidth from the LCP image?
4. Why can one CSS file delay LCP even if the LCP image is ready? *Hint:* The browser will not paint until the CSSOM is ready, so a slow blocking stylesheet holds back every paint including the image. *Follow-up:* How would you shorten the CSS critical path?
5. How do you measure CRP in DevTools? *Hint:* Use the Performance panel to see when CSS finishes, when parsing resumes and when the FCP and LCP markers fire. *Follow-up:* Which number in the demo corresponds to the FCP marker?
6. What does "render-blocking" mean for fonts? *Hint:* Text may be invisible or swapped until the font arrives, depending on font-display, which moves first meaningful text paint. *Follow-up:* When is font-display: optional the right choice?
7. When is inline critical CSS worth it? *Hint:* When a small above-the-fold slice removes a blocking round trip and the rest of the CSS can load asynchronously. *Follow-up:* What do you lose on repeat visits compared with a cached stylesheet?
8. How does HTTP/2 or HTTP/3 change CRP tactics? *Hint:* Multiplexing makes many small requests cheaper, but CSS is still render-blocking, so bundling choices change while blocking rules do not. *Follow-up:* Does HTTP/2 make inlining critical CSS pointless?

## Red flags

- Giant blocking bundles in `<head>` without measurement
- Treating async scripts as a cure for CSS-bound FCP
- Ignoring font-blocking phases for text-heavy LCP
- Preloading everything, so the LCP resource competes with the rest for bandwidth

## Challenges

1. **`simulateCrpWithPreload`**: preload discovery starts CSS earlier.
2. **`simulateFontBlocking`**: optional vs block font paint times.

```bash
npx vitest run --config vitest.challenges.config.ts 03-critical-rendering-path
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/03-critical-rendering-path).

## Go further

- Resource hints (`preconnect`, `preload`)
- [Chapter 17](../17-code-splitting/) code-splitting and [chapter 18](../18-images-and-cls/) images/CLS
