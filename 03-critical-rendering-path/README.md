# 03 · Critical Rendering Path

> Bytes → DOM/CSSOM → render tree → first paint; measure what actually blocks FCP.

## The problem

A page “feels slow” even though the HTML arrived quickly. Often render-blocking CSS (or blocking scripts in `<head>`) postpones first paint. Without a model of the **critical rendering path**, teams ship giant CSS bundles and guess at LCP/FCP fixes.

## How it works

![Diagram](../assets/03-critical-rendering-path.svg)

Simplified, deterministic rules in this chapter:

1. HTML parse advances over time; blocking JS pauses the parser.
2. All CSS here is render-blocking — FCP waits for CSSOM readiness.
3. `async` scripts do not delay parse/FCP; `defer` runs after parse and does not own FCP.

`simulateCrp(resources)` returns a paint timeline with `fcpMs` and parse milestones.

## The code

- [`simulateCrp`](critical-rendering-path.ts) — resources in → timeline + FCP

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

## How it's done in production

- [web.dev: Critical rendering path](https://web.dev/articles/critical-rendering-path)
- Chrome DevTools Performance / Coverage for unused CSS
- HTTP/2+ multiplexing helps download, not “CSS stopped being render-blocking”

## Interview angle

1. Walk from HTML bytes to first paint. *Follow-up:* Where does CSS block?
2. async vs defer vs blocking script — pick for analytics vs app bootstrap.
3. How do preload and prefetch differ?
4. Why can one CSS file delay LCP even if the LCP image is ready?
5. How do you measure CRP in DevTools?
6. What does “render-blocking” mean for fonts?
7. When is inline critical CSS worth it?
8. How does HTTP/2 or HTTP/3 change CRP tactics?

## Red flags

- Giant blocking bundles in `<head>` without measurement
- Treating async scripts as a cure for CSS-bound FCP
- Ignoring font-blocking phases for text-heavy LCP

## Challenges

1. **`simulateCrpWithPreload`** — preload discovery starts CSS earlier.
2. **`simulateFontBlocking`** — optional vs block font paint times.

```bash
npx vitest run --config vitest.challenges.config.ts 03-critical-rendering-path
```

## Go further

- Resource hints (`preconnect`, `preload`)
- Chapter 17 code-splitting and chapter 18 images/CLS
