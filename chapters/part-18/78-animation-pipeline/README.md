# 78 · Animation Pipeline

> Level: L4 · Part 18 · Builds on: 04, 05

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/78-animation-pipeline/). Bug cases on this topic: [transform/opacity vs layout properties](https://frontendcasebook.com/css-transition-gpu/), [When to Reach for GSAP](https://frontendcasebook.com/gsap-when-necessary/), [FLIP Technique for List Reorder](https://frontendcasebook.com/layout-animation-flip/), [Lottie vs CSS: Weight Budget](https://frontendcasebook.com/lottie-weight-budget/).
<!-- casebook:end -->

## The problem

A board view slides 500 cards into place when the user changes the grouping. The first version moves each card by setting `left` and `top` from `requestAnimationFrame`. Every frame then recalculates styles, lays out all 500 cards, repaints them and composites: about 17 ms of main-thread work against a 16.7 ms budget at 60 Hz, so 50 of 120 frames are dropped and the animation stutters at about 35 frames a second. Moving to `transform` from the same loop helps until something else blocks the main thread: two 80 ms long tasks still cost 10 frames. And the springy easing someone added explodes when the tab is throttled and frames arrive 250 ms apart.

## How it works

![Diagram: main thread: style layout paint, then compositor thread, then FLIP and springs](diagram.svg)

`frameCost` charges each technique per element with `COST`: script, style, layout, paint and composite. Animating `left`/`top` pays for all five on the main thread; animating `transform` from `requestAnimationFrame` skips layout and paint but still runs script and style; a CSS or Web Animations `transform` animation runs on the compositor thread, so the main thread does nothing per frame. `animate` steps 120 vsyncs: a frame's work starts at a vsync when the main thread is free and appears at the first vsync after it finishes, and a long task blocks every frame it covers. Left/top drops 50 frames and spends 1,202 ms on the main thread; transform from script drops 10, all during the long tasks; the compositor animation drops 0 and spends 0 ms.

FLIP (First, Last, Invert, Play) is how a layout change becomes a compositor animation: measure the first box, apply the new layout, measure the last box, then `flip` computes the transform that puts the element back where it was and the animation plays that transform back to nothing. `applyTopLeft` checks it on 1,000 random layout changes: the largest error is 0.000000 px, and the only main-thread cost is the one measurement, 10 ms. `springEuler` and `springSubstepped` integrate a spring with stiffness 170 and damping 26 using the frame time as the step: explicit Euler is fine at 16.7 ms but reaches 6.51e+3 with 250 ms frames, while fixed 1/240 s substeps keep it at 1.000.

## The code

- [`COST`, `frameCost`, `animate`](animation-pipeline.ts): per-frame cost by technique and dropped frames with long tasks
- [`flip`, `applyTopLeft`](animation-pipeline.ts): the FLIP inverse transform for a top-left origin
- [`springEuler`, `springSubstepped`](animation-pipeline.ts): spring integration with variable frame times

## Run it

```bash
npx tsx chapters/part-18/78-animation-pipeline/demo.ts
npx vitest run 78-animation-pipeline
```

<!-- demo-output:start -->
```text
MODEL: 500 cards slide across the screen for 120 frames at 60 Hz; two 80 ms long tasks hit the main thread
[1/3] Dropped frames by animation technique
technique                                       dropped frames (of 120)  main-thread time
----------------------------------------------  -----------------------  ----------------
left/top in requestAnimationFrame               50                       1202 ms
transform in requestAnimationFrame              10                       331 ms
transform as a CSS or Web Animations animation  0                        0 ms
FLIP: measure once, then a transform animation  0                        10 ms
[2/3] FLIP on 1000 random layout changes: invert the last box back onto the first
layout changes  largest error after inverting (px)
--------------  ----------------------------------
1000            0.000000
[3/3] A spring (stiffness 170, damping 26) from 0 to 1 over 2 s, stepped by frame time
integrator                                                largest position  position after 2 s
--------------------------------------------------------  ----------------  ------------------
explicit Euler, 16.7 ms frames                            1.000             1.000
explicit Euler, 250 ms frames (throttled or blocked tab)  6.51e+3           6.51e+3
semi-implicit Euler with 1/240 s substeps, 250 ms frames  1.000             1.000

RESULT: dropped frames: 50 of 120 animating left/top, 10 animating transform from requestAnimationFrame, 0 as a compositor animation, 0 with FLIP; FLIP's largest inversion error is 0.000000 px over 1000 changes.
        a spring stepped by explicit Euler peaks at 1.000 with 16.7 ms frames and 6.51e+3 with 250 ms frames; substepped it peaks at 1.000 and ends at 1.000.
```
<!-- demo-output:end -->

## Trade-offs

Compositor animations are limited to a few properties (`transform`, `opacity`, filters and, in Chromium, `background-color` and `clip-path`), and each animated element becomes its own layer, which costs GPU memory: promoting thousands of elements with `will-change` can be slower than not promoting them at all. FLIP needs one synchronous layout read, so it must read every element first and write afterwards (chapter 04), and scaling an element distorts its content unless children are counter-scaled. Script-driven animation is still needed for physics, gestures and anything that responds to input every frame; it should read the frame timestamp, use a stable integrator and stay cheap per frame. The View Transitions API does FLIP for whole page states, with less control over individual elements.

**Model limits:** costs are linear in element count with ±20% jitter per frame, the compositor never stalls, layers cost nothing to create, long tasks are fixed intervals, and the spring has unit mass. Real browsers also throttle or pause `requestAnimationFrame` in background tabs and can run some animations on the compositor even when they start from script.

## How it's done in production

- [web.dev: rendering performance](https://web.dev/articles/rendering-performance) and [compositor-only properties](https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count): the pixel pipeline and which properties skip layout and paint
- [web.dev: high-performance CSS animations](https://web.dev/articles/animations-guide): `transform` and `opacity`, and how to check in DevTools
- [MDN: Web Animations API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API) and [`will-change`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/will-change): animations from script and layer hints
- [Paul Lewis: FLIP your animations](https://aerotwist.com/blog/flip-your-animations/): the original write-up of the technique
- [MDN: View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API): FLIP for whole page states, built into the browser
- [Glenn Fiedler: fix your timestep](https://gafferongames.com/post/fix_your_timestep/) and [Ryan Juckett: damped springs](https://www.ryanjuckett.com/damped-springs/): stable physics with variable frame times

## Interview angle

1. Why does animating `left` drop frames when animating `transform` does not? *Hint:* `left` forces style, layout and paint for every element on every frame, about 17 ms for 500 cards; a compositor `transform` animation skips the main thread: 50 against 0 dropped frames. *Follow-up:* Which other properties are compositor-only?
2. Why can a `transform` animation driven from requestAnimationFrame still stutter? *Hint:* The script still runs on the main thread, so long tasks block it: 10 frames dropped to two 80 ms tasks. *Follow-up:* How would you keep it smooth while the page is busy?
3. How does FLIP work, and why is it fast? *Hint:* Measure first and last boxes, apply the inverse transform, then animate the transform back to none; only one forced layout, then compositor work: error 0.000000 px. *Follow-up:* What goes wrong when you read and write layout in a loop?
4. When does adding `will-change` make an animation slower? *Hint:* It promotes the element to its own layer, which uses GPU memory and compositing time; applied to many elements it slows the page. *Follow-up:* When would you add and remove it?
5. Why did the spring explode in a throttled tab? *Hint:* Explicit Euler with a 250 ms step is unstable for a stiff spring and reached 6.51e+3; fixed substeps or an exact solution stay at 1.000. *Follow-up:* Why not just clamp the frame time?
6. How do you check whether an animation runs on the compositor? *Hint:* Use the browser's performance panel and layer tools to see whether frames include layout and paint, and test with an artificial long task. *Follow-up:* How would you guard this in CI?
7. When would you use the View Transitions API instead of hand-written FLIP? *Hint:* For page or state changes where the browser can snapshot old and new views; hand-written FLIP gives finer control per element. *Follow-up:* How do you handle users who prefer reduced motion?
8. How do you animate a list reorder of 1,000 items? *Hint:* Animate only items visible in the viewport, batch reads then writes, and use transform-only animations. *Follow-up:* What does virtualization change?

## Red flags

- Animating `top`, `left`, `width` or `height` for movement
- Reading layout inside the animation loop after writing styles
- `will-change` on hundreds of elements "for performance"
- Physics stepped by raw frame time with explicit Euler
- Ignoring `prefers-reduced-motion`

## Challenges

1. **`flipTransform`**: the FLIP inverse for any `transform-origin`: the translate and scale that map the last box onto the first, with scale 1 when the last box has zero size.
2. **`springStep`**: advance a damped spring by any time step exactly, using the closed-form solution for under-, critically and over-damped springs, so one 500 ms step equals 500 steps of 1 ms.

```bash
npx vitest run --config vitest.challenges.config.ts 78-animation-pipeline
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-18/78-animation-pipeline).

## Go further

- [Chapter 04](../../part-01/04-layout-thrashing/) (layout thrashing): batching reads and writes, which FLIP depends on
- [Chapter 05](../../part-01/05-long-tasks-and-yield/) (long tasks and yield): why main-thread animation stutters while the page works
- [Chapter 11](../../part-03/11-virtualized-list/) (virtualized list): animating only what is on screen
- [Chrome: hardware-accelerated animations](https://developer.chrome.com/blog/hardware-accelerated-animations): which animations Chromium moves off the main thread
