# 35 · RTL Reflow & Layout

> Level: L3 · Part 9 · Builds on: 34

> dir=rtl logical vs physical bug counts.

## The problem

Switching a page from left-to-right to right-to-left should mirror its layout. CSS written with physical properties such as left, margin-right and padding-left stays put, so icons, gutters and arrows end up on the wrong side for Arabic or Hebrew users. Locale switches also change fonts and text widths, which can shift the layout after load.

## How it works

![Diagram](../assets/35-rtl-reflow-layout.svg)

`createReflowModel(dir)` lays out a `Box` inside a container and returns its `inlineStart` and `inlineEnd` positions plus a `bug` flag. A box positioned with a physical `left` keeps the same coordinate in RTL, so it is flagged as a bug, while a box positioned with a logical `start` inset mirrors to 984 in a 1000-wide container. `audit(boxes)` counts physical bugs and logical successes, and `reflowCost` models what flipping `dir` costs for N boxes. The demo finds 2 physical bugs and 3 logical boxes that are correct, with a reflow cost of 10 for 5 boxes.

## The code

- [`createReflowModel`](rtl-reflow-layout.ts)

## Run it

```bash
npx tsx 35-rtl-reflow-layout/demo.ts
npx vitest run 35-rtl-reflow-layout
```

<!-- demo-output:start -->
```text
SIMULATION: LTR→RTL — physical bugs vs logical props
[1/3] Audit under RTL
metric                      value
--------------------------  -----
physical bugs               2    
logical ok                  3    
reflow cost (5 boxes, rtl)  10   
[2/3] Mirror sample
box               dir  inlineStart  bug  
----------------  ---  -----------  -----
physical left:16  ltr  16           false
physical left:16  rtl  16           true 
logical start:16  rtl  984          false
[3/3] What the numbers mean
  Physical left/right lie in RTL; logical inset/margin mirror correctly.

RESULT: physical bugs 2; logical ok 3.
        Prefer logical CSS properties for RTL-safe layout.
```
<!-- demo-output:end -->

## Trade-offs

Logical properties such as `margin-inline-start` and `inset-inline-start` make one stylesheet work in both directions, at the cost of unlearning left and right and supporting older browsers where needed. Maintaining separate RTL stylesheets doubles the surface that can drift. Switching direction at runtime reflows the page, so avoid doing it during interaction, and locale-specific fonts can change text height and cause layout shift unless their metrics are matched.

**Model limits:** boxes positioned along one inline axis with a fixed cost per reflow; it omits bidirectional text within a line, vertical writing modes, mirrored icons and real layout cost.

## How it's done in production

- MDN [CSS logical properties and values](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_logical_properties_and_values): start, end, inline and block instead of left and right
- MDN [`dir` attribute](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/dir): where direction is declared
- W3C [Inline bidi markup](https://www.w3.org/International/articles/inline-bidi-markup/): isolating embedded runs of the other direction
- MDN [`unicode-bidi`](https://developer.mozilla.org/en-US/docs/Web/CSS/unicode-bidi): how mixed-direction text is reordered
- MDN [`font-display`](https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/font-display): controlling the swap that shifts text

## Interview angle

1. How do logical CSS properties differ from physical ones? *Hint:* Logical properties use start and end relative to the writing direction, so margin-inline-start flips automatically while margin-left does not. *Follow-up:* Which properties have no logical equivalent?
2. How do you format numbers and dates for RTL locales? *Hint:* Use Intl formatters with the locale, since digits, separators and field order differ, and isolate embedded numbers with bidi isolation. *Follow-up:* How do you keep a phone number from being reordered?
3. How do you load fonts per script without layout shift? *Hint:* Subset fonts per script, preload the active one and set size-adjust or matching fallback metrics so the swap does not shift text. *Follow-up:* What does font-display change here?
4. How do you screenshot-test RTL layouts? *Hint:* Render key screens with dir=rtl in CI and compare against baselines, plus a pseudo-locale with long strings. *Follow-up:* What changes in snapshots when strings expand?
5. What are physical-versus-logical bugs, and how does the audit find them? *Hint:* A physical left stays on the left in RTL, so the audit flags it, as in the demo's 2 bugs, while logical offsets mirror correctly. *Follow-up:* How would you fix the physical case without forking the stylesheet?
6. How does bidirectional text behave when mixed with Latin? *Hint:* The Unicode bidi algorithm reorders runs for display, so embedded Latin stays left-to-right inside an RTL paragraph unless isolated. *Follow-up:* When do you need bdi or isolation?
7. What is the reflow cost of switching locale at runtime? *Hint:* Changing dir invalidates layout for the subtree, so cost scales with box count, 10 for 5 boxes in the model, and it should happen before first paint. *Follow-up:* Where do you read the user's locale before first paint?
8. How do you make a component library RTL-ready? *Hint:* Use logical properties everywhere, flip directional icons through a class, and test each component in both directions. *Follow-up:* Which icons must not mirror?

## Red flags

- Using left, right, margin-left or padding-right for layout that should mirror
- Mirroring icons that must not flip, such as logos and media controls, and missing ones that must, such as arrows
- Assuming a string's display order is its memory order when mixing Latin with Arabic or Hebrew
- Loading a locale's font late with no matching fallback metrics, which shifts the layout
- Testing only in LTR

## Challenges

1. **`bidiReorder`**: split mixed-direction text into runs and mark the right-to-left ones.
2. **`localeFontCls`**: estimate the layout shift when a locale's font changes the line height.

```bash
npx vitest run --config vitest.challenges.config.ts 35-rtl-reflow-layout
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/35-rtl-reflow-layout).

## Go further

- [Chapter 34](../34-icu-messages/) (ICU messages): the locale data that drives direction
- [Chapter 18](../18-images-and-cls/) (images and CLS): shift from late-loading fonts and media
- [Chapter 40](../40-design-tokens-perf/) (design tokens and performance): logical spacing tokens
- [Chapter 41](../41-theming-runtime-cost/) (theming runtime cost): another preference that must apply before first paint
