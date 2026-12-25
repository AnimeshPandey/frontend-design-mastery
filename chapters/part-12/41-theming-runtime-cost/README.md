# 41 · Theming Runtime Cost

> Level: L4 · Part 12 · Builds on: 26, 40

> FOUC frames without pre-hydration theme vs blocker.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/41-theming-runtime-cost/). Bug cases on this topic: [Dark Mode via Design Tokens](https://frontendcasebook.com/dark-mode-tokens/).
<!-- casebook:end -->

## The problem

Dark mode needs the right theme applied before the first paint. If the page paints with the default theme and a script switches it after hydration, users see a flash of the wrong theme and the repaint costs work. The preference also has two sources, the operating system and an explicit user choice, and colours must stay legible whichever theme wins.

## How it works

![Diagram: theme, then blocker, then contrast](diagram.svg)

`createThemingModel()` resolves a `ThemeMode` of `light`, `dark` or `system` from the user's setting and the system's `prefers-color-scheme`. `bootWithoutBlocker` models applying the theme after the app loads and counts the `foucFrames` painted in the wrong theme, while `bootWithBlocker` models a small inline script in the head that reads the stored preference and sets the theme before first paint. `auditContrast(pairs, min)` computes each pair's WCAG contrast ratio from the colours' relative luminance and counts the pairs below `min`, 4.5:1 by default (normal text; pass 3 for large text and UI parts). In the demo, the default boot paints 2 wrong-theme frames and the blocker boot paints 0, and the audit finds 1 failing pair.

The third comparison prices the switch itself, after first paint. `themeViews` draws 10,000 page views with 1,000 to 6,000 elements on devices 1x to 4x slower than a fast laptop, and `switchCost` charges 0.005 ms per element to restyle and repaint, scaled by the device (model constants). Flipping the theme class on `html` cost 43 ms of main-thread work on average in one frame, and the longest frame at p75 was 59 ms: an abrupt change, but one frame. A fade through `* { transition: color 250ms, background-color 250ms }` cost 693 ms, because text color is not a property the compositor can animate, so all 15 frames restyle and repaint every element; the fade ran at 60 fps on only 11% of views. Running the flip inside a View Transition cost 48 ms: the browser snapshots the old page, applies the new theme once, and crossfades the two snapshots with an opacity animation on the compositor, so the fade was smooth on every view.

## The code

- [`createThemingModel`](theming-runtime-cost.ts)

## Run it

```bash
npx tsx chapters/part-12/41-theming-runtime-cost/demo.ts
npx vitest run 41-theming-runtime-cost
```

<!-- demo-output:start -->
```text
SIMULATION: FOUC without pre-hydration theme vs inline blocker
[1/3] Boot strategies
strategy        foucFrames  applied
--------------  ----------  -------
no-blocker      2           dark
inline-blocker  0           dark
[2/3] Contrast audit against WCAG's 4.5:1 for normal text
  contrast failures: 2 of 4 pairs
[3/3] Switching theme on 10,000 page views (1,000 to 6,000 elements, devices 1x to 4x slower): main-thread cost
theme switch                             main-thread ms (mean)  longest frame p75 ms  frames over 16.7 ms (mean)  fade smooth on
---------------------------------------  ---------------------  --------------------  --------------------------  --------------
flip the class on html                   43                     59                    0.9                         no fade
flip with 250 ms color transitions on *  693                    59                    14.2                        11% of views
flip inside a View Transition crossfade  48                     65                    0.9                         100% of views

RESULT: FOUC frames without blocker 2; with blocker 0; contrast fails 2.
        Pre-hydration theme script → 0 FOUC frames.
        theme switch: flip 43 ms; color transitions 693 ms, smooth on 11% of views; View Transition 48 ms, smooth on 100%.
```
<!-- demo-output:end -->

## Trade-offs

An inline blocking script guarantees no flash but adds a few hundred bytes of render-blocking JavaScript that must run before the page paints. Following the system preference alone needs no storage but ignores users who choose differently, while storing a choice needs a precedence rule, and a cookie if the server should render the chosen theme. Theme changes repaint the page, so paint containment can limit the cost, and every theme needs its own contrast check.

If the switch should animate, animate snapshots, not colors: wrap the flip in `document.startViewTransition` where it exists, flip directly where it does not or when `prefers-reduced-motion` is set, and never put a transition on every element to fade a theme.

**Model limits:** wrong-theme frames and contrast failures for one boot sequence; it omits theme classes rendered on the server from a cookie and contrast of non-text elements. The switch comparison charges every element the same restyle and paint cost, ignores paint containment and GPU memory for the snapshots, and counts compositor frames as free for the main thread.

## How it's done in production

- MDN [`prefers-color-scheme`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-color-scheme): reading and reacting to the system setting
- web.dev [`prefers-color-scheme`: hello darkness, my old friend](https://web.dev/articles/prefers-color-scheme): building dark mode without a flash
- MDN [`color-scheme`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/color-scheme): telling the browser which themes the page supports
- W3C [WCAG 2.2: Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html): the thresholds a real contrast check applies
- MDN [CSS `contain`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/contain): limiting how much a theme repaint touches

## Interview angle

1. How do you avoid a theme flash on first load? *Hint:* A tiny inline script in the head reads the stored or system preference and sets the theme class on `html` before first paint: 2 flash frames became 0. *Follow-up:* What does the blocking script cost?
2. How do system and user theme preferences interact? *Hint:* An explicit user choice wins, and `prefers-color-scheme` applies only when the user picked automatic (challenge 2). *Follow-up:* How does the user get back to automatic?
3. Why not fade a theme with a transition on every element? *Hint:* Text color animates on the main thread, so all 15 frames restyle and repaint: 693 ms of work, smooth on 11% of views. *Follow-up:* Which properties can the compositor animate?
4. How does a View Transition change the cost of a theme switch? *Hint:* It applies the theme once and crossfades two snapshots on the compositor: 48 ms of main-thread work and smooth on every view. *Follow-up:* What is your fallback where it is missing?
5. Where should the theme class live, and why? *Hint:* On `html`, so one class scopes every variable and the early script or the server can set it before any render. *Follow-up:* What if two tabs disagree?
6. How can paint containment limit the cost of a theme change? *Hint:* `contain: paint` on regions that keep their own theme bounds what repaints (challenge 1 builds theme islands). *Follow-up:* What does containment stop children from doing?
7. How do you check contrast across themes? *Hint:* Check every text and UI pair in each theme against the WCAG ratios (4.5:1 for normal text, 3:1 for large text and UI parts) in CI; the demo's audit failed 2 of 4 pairs: black on black at 1:1 and #aaa on white at 2.32:1. *Follow-up:* Which pairs fail most often in dark themes?
8. Where should the theme preference be stored? *Hint:* `localStorage` for client-only apps, or a cookie so the server renders the right theme into the first HTML. *Follow-up:* What does a cookie cost your CDN cache?

## Red flags

- Applying the theme only after hydration, which flashes the wrong theme
- Ignoring an explicit user choice and following only the system setting
- Storing the preference where the server cannot read it, with no early script to apply it, so server HTML flashes
- Checking contrast in one theme only
- Using colour alone to carry meaning in either theme

## Challenges

1. **`themeRepaint`**: with `contain` set, a theme switch paints fewer than all `nodes`.
2. **`resolveTheme`**: an explicit user preference wins over the system preference.

```bash
npx vitest run --config vitest.challenges.config.ts 41-theming-runtime-cost
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-12/41-theming-runtime-cost).

## Go further

- [Chapter 26](../../part-06/26-ssr-hydration/) (SSR and hydration): server HTML that already carries the theme
- [Chapter 40](../40-design-tokens-perf/) (design tokens and performance): the tokens a theme switch rewrites
- [Chapter 38](../../part-11/38-canvas-virtual-grid/) (canvas virtual grid): theming content that is drawn rather than styled
- [Chapter 18](../../part-04/18-images-and-cls/) (images and CLS): other first-paint shifts to avoid
