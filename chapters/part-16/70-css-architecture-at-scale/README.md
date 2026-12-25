# 70 · CSS Architecture at Scale

> Level: L5 · Part 16 · Builds on: 04, 40, 41

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/70-css-architecture-at-scale/). Bug cases on this topic: [Container Queries for Real Components](https://frontendcasebook.com/container-queries-component/), [Dropdown Under the Modal](https://frontendcasebook.com/dropdown-z-index-war/), [CSS Grid fr Unit Traps](https://frontendcasebook.com/grid-auto-fr-trap/), [Margin Collapse Surprises](https://frontendcasebook.com/margin-collapse-surprise/).
<!-- casebook:end -->

## The problem

An app uses a third-party component library and restyles its buttons, inputs and dialogs to match the brand. Each override is written the natural way, a selector with one or two classes, and most of them lose: the library's own selectors are more specific, so 155 of 200 overrides in the demo do nothing until someone adds `!important` or repeats a class to raise specificity. Another 15 win only because the app's CSS happens to load after the library's; when code splitting changes the order on one route, they lose there too. Separately, the app's data table uses a runtime CSS-in-JS library for bar widths, and every render with new data inserts more rules into the document: 436 on the first render, still 46 on the tenth, 1,842 in all, none ever removed.

## How it works

![Diagram: reset + library, then @layer order, then app overrides](diagram.svg)

`cascadeWinner` applies the author-origin part of the cascade: importance first, then cascade layers, then specificity, then source order. For normal declarations a later layer beats an earlier one and unlayered styles beat every layer; for `!important` declarations the order reverses. `makeOverrides` pairs each override's natural specificity with the library rule it targets, and `overrideOutcome` checks whether the override wins with the app's CSS loaded both after and before the library's. Without layers, 30 win as written, 155 need `!important` or a specificity hack and 15 depend on load order. With `@layer reset, library, components, app;` declared once at the top, all 200 win as written, because the app layer beats the library layer whatever the specificity and whatever order the files arrive in.

`createStyler` compares two ways to set a per-row value. Runtime CSS-in-JS turns each distinct value into a class and inserts a rule the first time it sees it, which triggers style recalculation and grows the stylesheet without limit. Extracted CSS ships one static rule, `.bar { width: var(--w) }`, and writes the value to a custom property on each row: 0 rules inserted, 500 property writes per render.

**Stylesheet growth.** The third comparison asks what the stylesheet itself costs as teams keep adding components. `makeApp` builds an app of up to 800 components, each with 3–8 styled elements that set 4–9 of 20 properties; a value is one of 10 steps on the token scale or, for a share of declarations, one of 1,000 off-scale values. `stylesheetSize` counts the rules and bytes each approach ships, at 18 bytes a declaration and 14, 6 or 12 bytes a component, utility or arbitrary-value class name (model constants), and ships only the utilities the app uses, as [Tailwind does](https://tailwindcss.com/docs/detecting-classes-in-source-files#overview). Component classes write one rule per element, so they grow with the app: 293 rules at 50 components, 4,370 rules and 467.8 kB at 800. Utility classes write one rule per distinct property and value, so the scale caps them at 20 × 10 = 200 rules: 199 at 50 components and 200 at 200 and at 800, 4.8 kB, but each element carries 31 bytes of class names against 14. That cap is the plateau [StyleX's docs](https://stylexjs.com/docs/learn/) promise for atomic CSS, and it holds only while values stay on the scale. An arbitrary value such as Tailwind's `top-[117px]` [generates a class on the fly](https://tailwindcss.com/docs/adding-custom-styles#using-arbitrary-values), so with 1 in 20 values off the scale the utilities reached 1,235 rules and were still growing, and with 1 in 3, 6,167, more rules than the component classes though still fewer bytes (183.8 kB).

## The code

- [`cascadeWinner`, `compareSpec`](css-architecture-at-scale.ts): the cascade order for author styles, layers included
- [`makeOverrides`, `overrideOutcome`](css-architecture-at-scale.ts): natural overrides against a library, with and without layers
- [`createStyler`](css-architecture-at-scale.ts): rule insertion by runtime CSS-in-JS against extracted CSS with custom properties
- [`makeApp`, `stylesheetSize`](css-architecture-at-scale.ts): rules and bytes shipped by component classes and utility classes as an app grows

## Run it

```bash
npx tsx chapters/part-16/70-css-architecture-at-scale/demo.ts
npx vitest run 70-css-architecture-at-scale
```

<!-- demo-output:start -->
```text
MODEL: 200 app overrides of a third-party component library's rules, and a 500-row table whose bar widths change on every render
[1/3] Overriding library styles, app selectors written naturally (1–2 classes)
stylesheet structure                    win as written  need !important or a specificity hack  win only if app CSS loads last
--------------------------------------  --------------  -------------------------------------  ------------------------------
unlayered library + app CSS             30              155                                    15
@layer reset, library, components, app  200             0                                      0
[2/3] 500 rows, bar width 0–2,000 px from fresh data on each of 10 renders
render  runtime CSS-in-JS: rules inserted  rules held  extracted CSS + custom property: rules inserted  rules held  custom-property writes
------  ---------------------------------  ----------  -----------------------------------------------  ----------  ----------------------
1       436                                436         0                                                1           500
2       350                                786         0                                                1           500
5       160                                1424        0                                                1           500
10      46                                 1842        0                                                1           500
[3/3] CSS shipped as the app grows to 800 components of 3–8 styled elements, 20 properties on a 10-step token scale
stylesheet                                       rules at 50 components  rules at 200 components  rules at 800 components  CSS kB at 800  class-name bytes per element
-----------------------------------------------  ----------------------  -----------------------  -----------------------  -------------  ----------------------------
component classes (BEM, CSS modules)             293                     1121                     4370                     467.8          14
utility classes, every value on the token scale  199                     200                      200                      4.8            31
utility classes, 1 in 20 values off the scale    270                     466                      1235                     35.9           32.5
utility classes, 1 in 3 values off the scale     691                     2012                     6167                     183.8          41.3

RESULT: 155 of 200 natural overrides lose to the library without layers and 15 more win only if the app's CSS loads last; with @layer, 0 and 0.
        runtime CSS-in-JS inserts 436 rules on the first render and 1842 over 10, holding 1842; extracted CSS inserts 0 and writes 500 custom properties a render.
        at 800 components: component classes 4370 rules, 467.8 kB; utilities on the token scale 200 rules, 4.8 kB, but 31 bytes of class names per element against 14; 1 in 20 values off the scale 1235 rules, 1 in 3 6167.
```
<!-- demo-output:end -->

## Trade-offs

Cascade layers fix the override problem at its root, but only for code you can place in a layer: a library that ships unlayered CSS has to be imported into a layer (`@import url(lib.css) layer(library)`), and a library's own `!important` rules become harder, not easier, to override, because important declarations in earlier layers win. The layer order must be declared once, before any other CSS, or the first file to mention a layer decides it. Utility-first CSS avoids most overrides by not writing component selectors at all, at the price of long class lists in markup. Runtime CSS-in-JS is convenient for props-driven styles but pays at render time, and streaming server rendering needs extra work to send each chunk's rules ahead of its HTML; compile-time systems (vanilla-extract, StyleX) keep the authoring model and, like CSS modules, produce static files, with dynamic values through custom properties. Dead CSS removal is only as good as its knowledge of which classes are used: class names built from strings at runtime defeat it.

For stylesheet size, utility classes win only with a closed scale. Component classes cost CSS in proportion to the app and almost nothing in markup, and an off-scale value costs them nothing extra; that 467.8 kB is the CSS worth splitting by route and pruning. Utility classes move bytes from CSS into every element's class list and stay small only while values come from the token scale (chapter 40): review or lint arbitrary values, and turn a one-off value into a token once it repeats.

**Model limits:** a single author origin, specificity drawn uniformly from 1-4 classes and 0-2 type selectors for library rules and 1-2 classes and 0-1 type selectors for app rules, two load orders, and no inline styles, scoping or `:where()`. Rule-insertion counts ignore the style-recalculation cost each insertion triggers, which is what users actually feel. The growth comparison draws properties, values and element counts from fixed distributions, uses fixed byte sizes and uncompressed bytes, has no state or breakpoint variants, and puts every off-scale value in a class, never an inline style.

## How it's done in production

- [MDN: `@layer`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer) and [CSS Cascading and Inheritance Level 5: cascade layers](https://www.w3.org/TR/css-cascade-5/#layering): layer order, unlayered styles and the reversal for `!important`
- [Selectors Level 4: calculating specificity](https://www.w3.org/TR/selectors-4/#specificity-rules) and [MDN: `:where()`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:where): the rules the first challenge implements, and the zero-specificity escape hatch
- [React 18 working group: library upgrade guide for `<style>`](https://github.com/reactwg/react-18/discussions/110): why runtime style injection during render is slow and what `useInsertionEffect` changes
- [vanilla-extract](https://vanilla-extract.style/) and [StyleX](https://stylexjs.com/docs/learn/): styles written in TypeScript or JavaScript, compiled to static CSS
- [Tailwind CSS: detecting classes in source files](https://tailwindcss.com/docs/detecting-classes-in-source-files) and [using arbitrary values](https://tailwindcss.com/docs/adding-custom-styles#using-arbitrary-values): utility CSS generated only for the classes the source uses, and the escape hatch that makes a class for any value
- [Chrome DevTools: coverage](https://developer.chrome.com/docs/devtools/coverage): measuring how much shipped CSS a page actually uses
- [CSS-Tricks: a complete guide to cascade layers](https://css-tricks.com/css-cascade-layers/): worked examples of adopting layers with third-party CSS

## Interview angle

1. How do you stop an app's style overrides from turning into a war of `!important`? *Hint:* Put reset, library, components and app styles in cascade layers declared in that order: all 200 overrides then win as written, against 30 without layers. *Follow-up:* How do you layer a library that ships plain CSS?
2. Why can an override work on one page and fail on another? *Hint:* With equal specificity, source order decides, and code splitting can change which file loads last: 15 overrides in the demo depend on it. *Follow-up:* How do layers remove that dependency?
3. What happens to `!important` inside cascade layers? *Hint:* The order reverses: an important declaration in an earlier layer beats one in a later layer, and layered important beats unlayered important. *Follow-up:* Why was it designed that way?
4. What does runtime CSS-in-JS cost on a data-heavy screen? *Hint:* A new rule for each new value, inserted at render time: 436 rules on the first render and 1,842 held after ten in the demo. *Follow-up:* How would you keep its authoring model without the cost?
5. Why does a utility-class stylesheet stop growing, and what makes it grow again? *Hint:* One rule per distinct property and value: 20 properties on a 10-step scale capped it at 200 rules from 200 components on, but 1 in 20 values off the scale took it to 1,235 at 800. *Follow-up:* How would you keep arbitrary values out in review or lint?
6. How is specificity calculated for `:is()`, `:not()` and `:where()`? *Hint:* `:is()` and `:not()` take their most specific argument, `:where()` always counts zero. *Follow-up:* How would you use `:where()` in a component library?
7. How do you find and remove CSS nobody uses? *Hint:* Walk each route's component graph, collect the classes those components reference, and compare with the classes their stylesheets define. *Follow-up:* What breaks that analysis?
8. Component classes or utility classes for an app that 30 teams keep adding to? *Hint:* At 800 components, component classes shipped 4,370 rules and 467.8 kB; utilities on the token scale 200 rules and 4.8 kB, for 31 bytes of class names per element against 14. *Follow-up:* Who owns the token scale and the layer order?

## Red flags

- `!important` count growing release after release
- Repeated classes such as `.btn.btn.btn` to win a specificity fight
- Overrides that depend on which CSS chunk loads last
- Runtime style injection for values that change on every render
- Global element selectors in component styles (`button { … }`)

## Challenges

1. **`specificity`**: a specificity calculator for real selectors: ids, classes, attributes, pseudo-classes, types and pseudo-elements, with `:is()`, `:not()` and `:has()` taking their most specific argument and `:where()` counting zero.
2. **`unusedCss`**: over a graph of routes, components and the classes they define and use, return the classes no route ever uses and, for each route, the bytes of CSS it ships but never applies.

```bash
npx vitest run --config vitest.challenges.config.ts 70-css-architecture-at-scale
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/70-css-architecture-at-scale).

## Go further

- [Chapter 04](../../part-01/04-layout-thrashing/) (layout thrashing): what forced layouts cost when style writes and geometry reads interleave
- [Chapter 40](../../part-12/40-design-tokens-perf/) (design tokens and performance): custom properties as the bridge between data and CSS
- [Chapter 41](../../part-12/41-theming-runtime-cost/) (theming runtime cost): what applying and switching a theme costs at runtime
- [Chapter 69](../69-web-components-and-shadow-dom/) (web components and shadow DOM): encapsulation as the other answer to leaking styles
- [MDN: `@layer`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer): syntax and examples
