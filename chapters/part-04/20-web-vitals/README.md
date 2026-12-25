# 20 · Web Vitals

> Level: L3 · Part 4 · Builds on: 03, 05, 18

> LCP, INP and CLS models on synthetic traces, with numbers you can rerun.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/20-web-vitals/). Bug cases on this topic: [RUM Dashboards Devs Actually Open During Incidents](https://frontendcasebook.com/observability-rum-dashboard/), [When Skeletons Beat Spinners (Product)](https://frontendcasebook.com/skeleton-vs-spinner-choice/), [The Layout Shift You Forgot (Fonts)](https://frontendcasebook.com/font-loading-cls/), [Lazy Loading the Wrong Image](https://frontendcasebook.com/image-lazy-above-fold/).
<!-- casebook:end -->

## The problem

Teams optimize FPS while users feel bad **INP**, or celebrate Lighthouse while CrUX is red. This chapter runs simplified forms of the metric rules on a **synthetic trace**: identify the LCP element, inject a long task, add shifts.

## How it works

![Diagram: LCP, then INP, then CLS](diagram.svg)

- **LCP**: paint event with largest size.
- **INP**: the slowest interaction, ignoring one for every 50 on the page, so on a short visit like this trace it is the worst one; long tasks overlapping clicks inflate it.
- **CLS**: the largest burst of shift scores, a session window of shifts less than 1 s apart and at most 5 s long. The model adds every shift on the trace, which gives the same score here because the two shifts are 100 ms apart.

The synthetic trace is a list of paints, interactions, long tasks and shifts with timestamps. Each metric is computed from it with a simplified form of its rule, so changing one event moves exactly the metric it should.

TTFB (time to first byte) is the first part of LCP: the wait for the first byte of the HTML, spent on redirects, connection setup and the server. Real-user monitoring (RUM) collects these metrics from real sessions through `PerformanceObserver`; CrUX is Google's public dataset of the same metrics, collected by Chrome from users who opted in.

The third comparison asks which number to report for responsiveness. `fieldVisits` generates 2,000 visits from three device tiers, 40% fast, 40% mid-range and 20% low-end, each with a varying number of interactions and 5% of interactions overlapping a long task. A lab run on one mid-range device with a few clicks reported 100 ms, comfortably good. The mean of every field interaction was 118 ms, also good, because an average hides the slow tail. INP takes each visit's slowest interaction, skipping one for every 50 so a single freak event does not define a long session, then reports the 75th percentile across visits: 407 ms, which needs improvement. Without the skip, the slowest interaction at p75 was 422 ms.

## The code

- [`largestContentfulPaint`](web-vitals.ts)
- [`interactionToNextPaint`](web-vitals.ts)
- [`cumulativeLayoutShift`](web-vitals.ts)

## Run it

```bash
npx tsx chapters/part-04/20-web-vitals/demo.ts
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
[3/3] One page, four ways to report its responsiveness over 2,000 field visits
how it is measured                              reported ms  verdict
----------------------------------------------  -----------  -----------------
lab: one mid-range device, a few clicks         100          good
field: mean of every interaction                118          good
field: p75 of each visit's slowest interaction  422          needs improvement
field: p75 of INP                               407          needs improvement

RESULT: LCP=hero-img@900ms; INP 40→260 ms; CLS 0.17.
        Simplified formulas on synthetic traces: hero wins LCP; long task inflates INP; shifts add CLS.
        same page: the lab said 100 ms (good), the field mean 118 ms, the slowest interaction at p75 422 ms, and INP at p75 407 ms (needs improvement).
```
<!-- demo-output:end -->

## Trade-offs

| | Lab | Field (RUM) |
|---|---|---|
| Control | High | Real devices/networks |
| Risk | Overfit to Lighthouse | Noisy but user-true |
| Use | Debug | Gate releases |

Lab runs are repeatable and good for debugging a regression, but they use one device and network. Field data from real users decides whether a release is healthy, so gate budgets on field percentiles rather than a single Lighthouse score.

Report the p75 of the real metric from the field and debug in the lab. A lab device shows the page's typical cost; the field shows who suffers, so split INP by device class before deciding what to fix.

**Model limits:** a synthetic trace scored with simplified rules; it does not stop LCP at the first tap, scroll or key press as browsers do, and omits CLS session windows ([chapter 18](../18-images-and-cls/) adds them). The field comparison invents device tiers, interaction counts and the long-task rate, and its lab figure is a fixed number, not a simulated run.

## How it's done in production

- web.dev [Web Vitals](https://web.dev/articles/vitals): the three metrics and their good, needs-improvement and poor thresholds
- [`web-vitals`](https://github.com/GoogleChrome/web-vitals) library: how field data is collected, including attribution builds
- Chrome [CrUX in PageSpeed Insights](https://developer.chrome.com/docs/crux/guides/pagespeed-insights#metric_thresholds): what the 75th-percentile field numbers actually mean
- web.dev [Interaction to Next Paint](https://web.dev/articles/inp): input delay, processing time and presentation delay

## Interview angle

1. How would you explain LCP, INP and CLS to a product manager? *Hint:* When the main content appears (the hero at 900 ms), how quickly the page answers input (40 ms, 260 with a long task), and how much it jumps (0.17). *Follow-up:* What are the good thresholds?
2. Why can a lab run look good while field data is poor? *Hint:* The lab reported 100 ms; INP at p75 over 2,000 field visits was 407 ms, because low-end devices and rare long-task overlaps show up in the field, not in a few lab clicks. *Follow-up:* Which field metric would you check first?
3. Why is INP not an average? *Hint:* The mean of every interaction was 118 ms and good, while the slowest interactions people felt put INP at 407 ms. *Follow-up:* Why the 75th percentile across visits rather than the median?
4. Why does INP skip one interaction in every 50? *Hint:* So one freak event does not define a long session; without the skip the p75 was 422 ms instead of 407. *Follow-up:* What kind of page does that rule change most?
5. How do you attribute a bad INP to a specific long task? *Hint:* Find the interaction through INP attribution, then the long tasks overlapping its input delay; the demo's long task on click raised it from 40 to 260 ms. *Follow-up:* How do you tell input delay from processing time?
6. How do you find which element became the LCP? *Hint:* Read the LCP entry's element from a `PerformanceObserver`, as with the demo's hero image at 900 ms (challenge 1). *Follow-up:* What if the LCP element changes between loads?
7. How do you set and enforce performance budgets? *Hint:* Take thresholds from field percentiles, track them per release and per device class, and alert when they regress. *Follow-up:* Which percentile do you gate on?
8. How do you connect real-user monitoring to releases? *Hint:* Tag each beacon with the release id and compare distributions before and after every deploy. *Follow-up:* How do you avoid confusing a release with a seasonal change?

## Red flags

- Optimizing FPS while ignoring INP
- Lab-only celebration
- No attribution
- Lazy-loading LCP

## Challenges

1. **`attributeLcp`**: report the LCP element's name from element timing (its `elementtiming` attribute).
2. **`interactionToNextPaintFiltered`**: compute INP with simplified interaction exclusion rules.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-04/20-web-vitals).

## Go further

- [Chapter 05](../../part-01/05-long-tasks-and-yield/) long tasks
- [Chapter 18](../18-images-and-cls/) CLS images
