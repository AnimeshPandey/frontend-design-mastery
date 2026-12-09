# 20 · Web Vitals

> LCP, INP, and CLS models on synthetic traces — numbers, not slogans.

## The problem

Teams optimize FPS while users feel bad **INP**, or celebrate Lighthouse while CrUX is red. This chapter runs textbook formulas on a **synthetic trace**: identify the LCP element, inject a long task, add shifts.

## How it works

![Diagram](../assets/20-web-vitals.svg)

- **LCP** — paint event with largest size.
- **INP** — worst interaction; long tasks overlapping clicks inflate it.
- **CLS** — sum of shift scores on the trace.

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

## How it's done in production

- web-vitals library
- CrUX methodology
- Good thresholds: LCP / INP / CLS on web.dev

## Interview angle

1. Explain LCP/INP/CLS to a PM. *Follow-up:* Thresholds.
2. Lab 100 but field poor — why?
3. Attribute bad INP to a long task.
4. What element became LCP?
5. CLS from fonts vs images.
6. Performance budgets.
7. Third-party scripts vs INP.
8. Correlate RUM with releases.

## Red flags

- Optimizing FPS while ignoring INP
- Lab-only celebration
- No attribution
- Lazy-loading LCP

## Challenges

1. **`attributeLcp`** — element timing name.
2. **`interactionToNextPaintFiltered`** — exclusion rules.

## Go further

- Chapter 05 long tasks
- Chapter 18 CLS images
