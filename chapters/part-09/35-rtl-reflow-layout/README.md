# 35 · RTL Reflow & Layout

> Level: L3 · Part 9 · Builds on: 34

> dir=rtl logical vs physical bug counts.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/35-rtl-reflow-layout/). Bug cases on this topic: [RTL Layout Regressions Nobody Caught in CI](https://frontendcasebook.com/i18n-rtl-regression/), [flex: min-width: 0 Saves Dashboards](https://frontendcasebook.com/flex-min-width-zero/), [The One Pixel That Broke the Layout](https://frontendcasebook.com/horizontal-scroll-one-pixel/), [Logical Properties for RTL-Ready UI](https://frontendcasebook.com/logical-properties-rtl/).
<!-- casebook:end -->

## The problem

Switching a page from left-to-right to right-to-left should mirror its layout. CSS written with physical properties such as left, margin-right and padding-left stays put, so icons, gutters and arrows end up on the wrong side for Arabic or Hebrew users. Locale switches also change fonts and text widths, which can shift the layout after load.

## How it works

![Diagram: physical, then logical, then RTL ok](diagram.svg)

`createReflowModel(dir)` returns a model whose `layout(box, width)` places a `Box` inside a container and returns its `inlineStart` and `inlineEnd` positions plus a `bug` flag. A box positioned with a physical `left` keeps the same coordinate in RTL, so it is flagged as a bug, while a box positioned with a logical `start` inset mirrors to 984 in a 1000-wide container. `audit(boxes)` counts physical bugs and logical successes, and `reflowCost` models what flipping `dir` costs for N boxes. The demo finds 2 physical bugs and 3 logical boxes that are correct, with a reflow cost of 10 for 5 boxes.

The third comparison is about the other thing localization does to layout: it makes text longer. `toolbars` builds 300 toolbars with 1624 English labels of 4 to 13 characters in a 760 px bar, and `labelPx` translates them into a language 30% longer and one 60% longer, with short labels growing more, as they tend to in translation. Fixed 128 px buttons, sized to fit the longest English label, cut off 0 English labels, 488 in the 30% language and 856 in the 60% one. Buttons sized to their content cut nothing; with wrapping, 10 English toolbars grew a second row, then 91 and 162 of 300. An overflow menu kept every toolbar on one row and moved 14, 159 and 321 buttons into a More menu, where they are one click further away.

## The code

- [`createReflowModel`](rtl-reflow-layout.ts)

## Run it

```bash
npx tsx chapters/part-09/35-rtl-reflow-layout/demo.ts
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
[3/3] 300 toolbars, 1624 labels, in a 760 px bar: what translation does to three layouts
layout                                   what goes wrong                  English  30% longer  60% longer
---------------------------------------  -------------------------------  -------  ----------  ----------
fixed 128 px buttons                     labels cut off                   0        488         856
buttons sized to content, wrapping       toolbars that grow a second row  10       91          162
buttons sized to content, overflow menu  buttons moved into More          14       159         321

RESULT: physical bugs 2; logical ok 3.
        Prefer logical CSS properties for RTL-safe layout.
        1624 labels 60% longer: fixed buttons cut 856; wrapping grew 162 of 300 toolbars; an overflow menu hid 321 buttons (English: 0, 10, 14).
```
<!-- demo-output:end -->

## Trade-offs

Logical properties such as `margin-inline-start` and `inset-inline-start` make one stylesheet work in both directions, at the cost of unlearning left and right and supporting older browsers where needed. Maintaining separate RTL stylesheets doubles the surface that can drift. Switching direction at runtime reflows the page, so avoid doing it during interaction, and locale-specific fonts can change text height and cause layout shift unless their metrics are matched.

Size controls to their content and decide up front what happens when a row runs out of space: wrap, move items to an overflow menu, or let labels truncate with the full text available. A design that fits English exactly has no room for translations, which normally run longer.

**Model limits:** boxes positioned along one inline axis with a fixed reflow cost per box, doubled in RTL; it omits bidirectional text within a line, vertical writing modes, mirrored icons and real layout cost. The toolbar comparison gives every character the same width, draws expansion from fixed model factors rather than real translations, and ignores scripts whose glyphs are wider or taller than Latin.

## How it's done in production

- MDN [CSS logical properties and values](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Logical_properties_and_values): start, end, inline and block instead of left and right
- MDN [`dir` attribute](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/dir): where direction is declared
- W3C [Inline bidi markup](https://www.w3.org/International/articles/inline-bidi-markup/): isolating embedded runs of the other direction
- MDN [`unicode-bidi`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/unicode-bidi): the embedding and isolation behind `dir` and `bdi`, which authors should not set directly
- MDN [`font-display`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@font-face/font-display): controlling the swap that shifts text

## Interview angle

1. How do logical CSS properties differ from physical ones? *Hint:* Logical properties use start and end relative to the writing direction, so `margin-inline-start` flips and `margin-left` does not: the audit flagged 2 physical bugs. *Follow-up:* Which properties have no logical equivalent?
2. How would you fix a physical `left` without forking the stylesheet? *Hint:* Replace it with `inset-inline-start`: the logical box moved to 984 px in a 1000 px RTL container. *Follow-up:* How would you find every physical property in a codebase?
3. What does text expansion do to fixed-width controls? *Hint:* Buttons sized for English cut 488 of 1624 labels in a language 30% longer and 856 in one 60% longer. *Follow-up:* Why do short labels grow most?
4. How do you lay out a toolbar for every language? *Hint:* Size buttons to content, then wrap (162 of 300 toolbars grew a row at 60% longer) or move items to an overflow menu (321 buttons moved). *Follow-up:* Which items must never go into the overflow menu?
5. How do you load fonts per script without layout shift? *Hint:* Subset per script, preload the active one and match fallback metrics with `size-adjust` and `ascent-override`/`descent-override` (challenge 2 measures the shift). *Follow-up:* What does `font-display` change here?
6. How does bidirectional text behave when mixed with Latin? *Hint:* The Unicode bidi algorithm reorders runs for display, so embedded Latin stays left to right inside RTL text; isolating it keeps punctuation and numbers at its edges from being misplaced (challenge 1). *Follow-up:* When do you need `bdi` or isolation?
7. What is the reflow cost of switching direction at runtime? *Hint:* Changing `dir` invalidates layout for the subtree, 10 units for 5 boxes in the model, so set it before first paint. *Follow-up:* Where do you read the locale before first paint?
8. How do you make a component library RTL-ready? *Hint:* Logical properties everywhere, directional icons flipped through a class, and every component tested in both directions and with long strings. *Follow-up:* Which icons must not mirror?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-09/35-rtl-reflow-layout).

## Go further

- [Chapter 34](../34-icu-messages/) (ICU messages): per-locale plural and select rules, the strings this layout has to fit
- [Chapter 18](../../part-04/18-images-and-cls/) (images and CLS): shift from late-loading fonts and media
- [Chapter 40](../../part-12/40-design-tokens-perf/) (design tokens and performance): spacing tokens and the layout they trigger when they change
- [Chapter 41](../../part-12/41-theming-runtime-cost/) (theming runtime cost): another preference that must apply before first paint
