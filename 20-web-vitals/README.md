# 20 · Web Vitals

> Level: L3 · Part 4 · Builds on: 03, 05, 18

> LCP, INP, and CLS models on synthetic traces — numbers, not slogans.

## The problem

Teams optimize FPS while users feel bad **INP**, or celebrate Lighthouse while CrUX is red. This chapter runs textbook formulas on a **synthetic trace**: identify the LCP element, inject a long task, add shifts.

## How it works

![Diagram](../assets/20-web-vitals.svg)

- **LCP** — paint event with largest size.
- **INP** — worst interaction; long tasks overlapping clicks inflate it.
- **CLS** — sum of shift scores on the trace.

The synthetic trace is a list of paints, interactions, long tasks and shifts with timestamps. Each metric is computed from it with its textbook rule, so changing one event moves exactly the metric it should.

TTFB (time to first byte) is the part of LCP spent waiting for the server. Real-user monitoring (RUM) collects these metrics from real sessions through `PerformanceObserver`; CrUX is the public aggregate of that field data.

## The code

- [`largestContentfulPaint`](web-vitals.ts)
- [`interactionToNextPaint`](web-vitals.ts)
- [`cumulativeLayoutShift`](web-vitals.ts)

## Run it

```bash
npx tsx 20-web-vitals/demo.ts
npx vitest run 20-web-vitals
```

<!-- demo-output:start -->
```text
SIMULATION: synthetic performance trace (LCP / INP / CLS)
[1/3] Identify LCP element
metric       value   
-----------  --------
LCP element  hero-img
LCP ms       900     
LCP size     120000  
[2/3] Inject long task and layout shifts
scenario              INP ms  CLS 
--------------------  ------  ----
interaction only      40      0   
+ long task on click  260     0   
+ shifts              260     0.17
[3/3] What the numbers mean
  LCP tracks the largest paint; INP rises when a long task blocks the interaction;
  CLS sums shift scores on the synthetic trace.

RESULT: LCP=hero-img@900ms; INP 40→260 ms; CLS 0.17.
        Textbook formulas on synthetic traces: hero wins LCP; long task inflates INP; shifts add CLS.
```
<!-- demo-output:end -->

## Trade-offs

| | Lab | Field (CrUX) |
|---|---|---|
| Control | High | Real devices/networks |
| Risk | Overfit to Lighthouse | Noisy but user-true |
| Use | Debug | Gate releases |

Lab runs are repeatable and good for debugging a regression, but they use one device and network. Field data from real users decides whether a release is healthy, so gate budgets on field percentiles rather than a single Lighthouse score.

**Model limits:** a synthetic trace scored with simplified rules; it omits LCP candidates that change after scroll or input, the INP percentile over many interactions, CLS session windows and field variance.

## How it's done in production

- web-vitals library
- CrUX methodology
- Good thresholds: LCP / INP / CLS on web.dev
- web.dev [Web Vitals](https://web.dev/articles/vitals) — the three metrics and their good, needs-improvement and poor thresholds
- [`web-vitals`](https://github.com/GoogleChrome/web-vitals) library — how field data is collected, including attribution builds
- Chrome [CrUX methodology](https://developer.chrome.com/docs/crux/methodology) — what the 75th-percentile field numbers actually mean
- web.dev [Interaction to Next Paint](https://web.dev/articles/inp) — input delay, processing time and presentation delay

## Interview angle

1. How would you explain LCP, INP and CLS to a product manager? *Hint:* LCP is when the main content appears, INP is how quickly the page responds to input, and CLS is how much the layout jumps. *Follow-up:* What are the good thresholds?
2. Why can a Lighthouse score of 100 coexist with poor field data? *Hint:* Lighthouse is one simulated device and network, while field data covers real devices, long sessions and interactions it never performs. *Follow-up:* Which field metric would you check first?
3. How do you attribute a bad INP to a specific long task? *Hint:* Use INP attribution to find the interaction, then match it to the long tasks and scripts that overlapped its input delay. *Follow-up:* How do you tell input delay from processing time?
4. How do you find which element became the LCP? *Hint:* Read the LCP entry's element attribution from a PerformanceObserver, as with the demo's hero image at 900 ms. *Follow-up:* What if the LCP element changes between page loads?
5. How do font, image and inserted-content shifts differ in their CLS causes? *Hint:* Images shift when unsized, fonts when swapped with different metrics, and inserted content when it pushes existing content down. *Follow-up:* Which fix is cheapest for each?
6. How do you set and enforce performance budgets? *Hint:* Pick thresholds from field percentiles, track them per release and fail CI or alert when they regress. *Follow-up:* Which percentile do you gate on?
7. How do third-party scripts affect INP? *Hint:* They add main-thread tasks and handlers outside your control, lengthening input delay and processing time. *Follow-up:* How would you contain a slow tag?
8. How do you correlate real-user monitoring with releases? *Hint:* Tag real-user beacons with the release id and compare metric distributions before and after each deploy. *Follow-up:* How do you avoid confusing a release with a seasonal change?

## Red flags

- Optimizing FPS while ignoring INP
- Lab-only celebration
- No attribution
- Lazy-loading LCP

## Challenges

1. **`attributeLcp`** — report the LCP element's name from element timing.
2. **`interactionToNextPaintFiltered`** — compute INP with simplified interaction exclusion rules.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/20-web-vitals).

## Go further

- Chapter 05 long tasks
- Chapter 18 CLS images
