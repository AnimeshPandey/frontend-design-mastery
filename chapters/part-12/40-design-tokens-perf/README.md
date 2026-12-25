# 40 · Design Tokens Perf

> Level: L4 · Part 12 · Builds on: 04

> CSS var theme switch vs inline style layouts.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/40-design-tokens-perf/).
<!-- casebook:end -->

## The problem

A design system exposes colours, spacing and type as tokens, and runtime theming changes them without a rebuild. How you apply a theme decides its cost. Writing every token as an inline style on every component touches every node, and forces a layout for each when script reads layout between the writes, while changing a few CSS custom properties on the root lets the cascade update everything in a single pass.

## How it works

![Diagram: css vars, then inline, then layouts](diagram.svg)

`createTokenPerfModel()` compares two ways to switch a theme across N components. `switchCssVars(count, next)` writes each token of the new theme once on the root and reports one layout and a handful of style writes, while `switchInline(count, next)` writes every token on every component and reports one layout per component and a style write per token per component. In the demo with 500 components the CSS variable switch costs 1 layout and 3 style writes, and the inline approach costs 500 layouts and 1,500 style writes.

The third comparison changes one token for one widget. `dashboard` draws 12 widgets with 5030 elements between them, a fifth of each widget's elements read the accent color, and `tokenUpdate` charges 0.001 ms per style write, 0.002 ms per restyled element and 0.004 ms per element laid out (model constants). A custom property is inherited, so changing it can restyle every element below the one it is set on; the model restyles them all. Writing an inline style on each element that uses the color cost 84 writes and 0.25 ms; setting `--accent` on `:root` cost one write but restyled all 5030 elements, 10.06 ms; setting it on the widget's own root restyled its 419 elements, 0.84 ms. A layout token behaves differently: `--gap` on the widget's root also laid out all 5030 elements, 20.96 ms, because the widget's new size moves everything after it. Giving the widget a fixed size and `contain: strict` kept layout inside it, 2.52 ms.

Treat tokens as data: one JSON source compiles to CSS variables, platform files and documentation, so a value changes in one place.

## The code

- [`createTokenPerfModel`](design-tokens-perf.ts)

## Run it

```bash
npx tsx chapters/part-12/40-design-tokens-perf/demo.ts
npx vitest run 40-design-tokens-perf
```

<!-- demo-output:start -->
```text
SIMULATION: 500 components — CSS vars vs inline theme switch
[1/3] Layout / style writes
strategy       layoutCount  styleWrites
-------------  -----------  -----------
css-vars       1            3
inline-styles  500          1500
[2/3] What changed
  CSS variables: one cascade pass on the root.
  Inline styles: write every token on every component → N layouts.
[3/3] Changing one token for one widget on a dashboard of 12 widgets and 5030 elements, mean over widgets
where the token changes                            style writes  elements restyled  elements laid out  model ms
-------------------------------------------------  ------------  -----------------  -----------------  --------
inline style on each element that uses it          84            84                 0                  0.25
--accent on :root                                  1             5030               0                  10.06
--accent on the widget's root                      1             419                0                  0.84
--gap on the widget's root (a layout token)        1             419                5030               20.96
--gap on a fixed-size widget with contain: strict  1             419                419                2.52

RESULT: css-vars layouts 1; inline layouts 500 (500 components).
        Theme switch cost: CSS vars ≪ per-node inline styles.
        one widget's accent: on :root 10.06 ms, on the widget 0.84 ms; its gap 20.96 ms, or 2.52 ms with contain: strict.
```
<!-- demo-output:end -->

## Trade-offs

CSS variables make runtime switching cheap and keep tokens in one place, but a large token graph still costs bytes, and deep fallback chains make the cascade harder to debug. Inline styles are explicit and scoped but multiply work with the component count, and a stylesheet can override them only with `!important`. Server-rendered class themes avoid runtime writes entirely, trading flexibility for a fixed set of themes.

Set a token as low in the tree as the change reaches: a page-wide theme belongs on `:root`, a per-widget override on the widget. Color tokens restyle and repaint; spacing and size tokens also lay out, so isolate their consumers with containment when they change at runtime.

**Model limits:** layouts and style writes for two ways to switch a theme, counting a layout per component for inline styles as if script read layout after each; it omits selector matching. The single-token comparison uses fixed per-element costs, assumes a changed variable restyles its whole subtree (Chrome 84 added a cheaper path for elements that do not read it), and treats any uncontained layout change as laying out the whole page.

## How it's done in production

- MDN [Using CSS custom properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascading_variables/Using_custom_properties): inheritance, scope and fallbacks
- Design Tokens Community Group [Format module 2025.10](https://www.designtokens.org/tr/2025.10/format/): the JSON format for exchanging tokens between tools, stable since October 2025
- MDN [CSS cascading and inheritance](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascade): how cascading and inheritance give a variable its value
- [Style Dictionary](https://styledictionary.com/): generating CSS, JavaScript and native outputs from one token source

## Interview angle

1. How do you structure token tiers, from primitive to semantic? *Hint:* Primitives name raw values, semantic tokens name intent such as text-primary, and component tokens bind intent to a part, so a theme remaps only the semantic tier. *Follow-up:* What belongs in the component tier?
2. How do you theme at runtime without a rebuild? *Hint:* Define tokens as CSS custom properties and swap their values on the root: 1 layout and 3 style writes for 500 components, against 500 layouts inline. *Follow-up:* How do you animate a theme change?
3. Where should a token override live? *Hint:* As low as the change reaches: one widget's accent on `:root` restyled 5030 elements (10.06 ms), on the widget 419 (0.84 ms). *Follow-up:* When is `:root` the right place?
4. Why does changing a spacing token cost more than a color token? *Hint:* Color restyles and repaints but skips layout; `--gap` changed the widget's size and laid out all 5030 elements, 20.96 ms. *Follow-up:* How would you see that in a Performance trace?
5. How does CSS containment change the cascade cost of a layout token? *Hint:* A fixed-size widget with `contain: strict` kept layout inside it: 2.52 ms instead of 20.96. *Follow-up:* What does `contain: strict` cost the widget?
6. When do CSS variables beat a JS theme object? *Hint:* When many elements share values and the theme switches often; a JS object suits logic that needs values in script. *Follow-up:* When would you read a variable in script?
7. How do class-based themes work with SSR (chapter 26)? *Hint:* Render the theme class on `html` in the server HTML so the first paint is themed with no client writes (challenge 2). *Follow-up:* What if the user changes theme after load?
8. How do you keep the token graph from bloating bundles? *Hint:* Treat tokens as data from one source, ship only the tokens a page references, and measure the output (challenge 1). *Follow-up:* How would you find unused tokens?

## Red flags

- Setting every token as an inline style on every component during a theme switch
- Shipping the full token graph, including unused tokens, to every page
- Reading computed styles in a loop while switching themes, which forces style recalculation, and often layout, on each read
- Flat, unnamed tokens such as color-1 with no semantic tier
- Different token values for the same intent on the server and the client

## Challenges

1. **`tokenBundleSize`**: sum only the tokens a page actually references from the graph.
2. **`ssrThemeSwitch`**: apply a theme with a class on `html` and zero inline style writes.

```bash
npx vitest run --config vitest.challenges.config.ts 40-design-tokens-perf
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-12/40-design-tokens-perf).

## Go further

- [Chapter 04](../../part-01/04-layout-thrashing/) (layout thrashing): why reading layout between per-node writes forces layout
- [Chapter 41](../41-theming-runtime-cost/) (theming runtime cost): avoiding the flash before the theme applies
- [Chapter 26](../../part-06/26-ssr-hydration/) (SSR and hydration): server HTML that paints before any script, and mismatches when the client renders differently
- [Chapter 35](../../part-09/35-rtl-reflow-layout/) (RTL and reflow layout): logical properties such as `margin-inline-start` for spacing that mirrors
