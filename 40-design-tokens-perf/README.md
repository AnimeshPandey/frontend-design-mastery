# 40 · Design Tokens Perf

> Level: L4 · Part 12 · Builds on: 04

> CSS var theme switch vs inline style layouts.

## The problem

A design system exposes colours, spacing and type as tokens, and runtime theming changes them without a rebuild. How you apply a theme decides its cost. Writing every token as an inline style on every component touches every node and forces layout for each, while changing a few CSS custom properties on the root lets the cascade update everything in a single pass.

## How it works

![Diagram](../assets/40-design-tokens-perf.svg)

`createTokenPerfModel()` compares two ways to switch a theme across N components. `switchCssVars(count, next)` writes the changed tokens once on the root and reports one layout and a handful of style writes, while `switchInline(count, next)` writes every token on every component and reports one layout per component and a style write per token per component. In the demo with 500 components the CSS variable switch costs 1 layout and 3 style writes, and the inline approach costs 500 layouts and 1,500 style writes.

Treat tokens as data: one JSON source compiles to CSS variables, platform files and documentation, so a value changes in one place.

## The code

- [`createTokenPerfModel`](design-tokens-perf.ts)

## Run it

```bash
npx tsx 40-design-tokens-perf/demo.ts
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
[3/3] What the numbers mean
  Prefer token CSS variables for runtime theme switches.

RESULT: css-vars layouts 1; inline layouts 500 (500 components).
        Theme switch cost: CSS vars ≪ per-node inline styles.
```
<!-- demo-output:end -->

## Trade-offs

CSS variables make runtime switching cheap and keep tokens in one place, but a large token graph still costs bytes, and deep fallback chains make the cascade harder to debug. Inline styles are explicit and scoped but multiply work with the component count and cannot be themed by a stylesheet. Server-rendered class themes avoid runtime writes entirely, trading flexibility for a fixed set of themes.

**Model limits:** layouts and style writes for two ways to switch a theme; it omits per-element style recalculation cost, selector matching and how many elements actually use each token.

## How it's done in production

- MDN [Using CSS custom properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties): inheritance, scope and fallbacks
- Design Tokens Community Group [Format module](https://www.designtokens.org/tr/drafts/format/): the draft interchange format for tokens
- MDN [The CSS cascade](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_cascade): how a variable's final value is resolved
- [Style Dictionary](https://styledictionary.com/): generating CSS, JavaScript and native outputs from one token source

## Interview angle

1. How do you structure token tiers, from primitive to semantic? *Hint:* Primitives name raw values, semantic tokens name intent such as text-primary, and component tokens bind intent to a part, so themes remap only the semantic tier. *Follow-up:* What belongs in the component tier?
2. How do you theme at runtime without a rebuild? *Hint:* Define tokens as CSS custom properties and swap their values on the root or a scope, so one cascade pass restyles everything. *Follow-up:* How do you animate a theme change?
3. How do class-based themes work with SSR (chapter 26)? *Hint:* Render the theme class on html in the server HTML so the first paint is already themed and no client style writes are needed. *Follow-up:* What if the user changes theme after load?
4. How do you measure style recalculation cost? *Hint:* Record a Performance trace around the switch and read the Recalculate Style and Layout counts, as the demo's 1 versus 500. *Follow-up:* Which counter exposes forced layout?
5. When do CSS variables beat a JavaScript theme object? *Hint:* Variables win when many elements share values and you switch often, while a JS object suits logic that needs the values in script. *Follow-up:* When would you read a variable in script?
6. How do you keep the token graph from bloating bundles? *Hint:* Ship only referenced tokens per page or theme, split by tier, and generate the output from a single source. *Follow-up:* How would you detect unused tokens?
7. What does the cascade cost when themes nest? *Hint:* Each scope that redefines variables creates a new cascade context, so deep nesting adds lookups and makes values harder to trace. *Follow-up:* When would you scope a theme to a subtree?
8. How do you package tokens for a design system? *Hint:* Publish tokens from one source in a standard format and generate CSS, JS and native outputs from it. *Follow-up:* How do you version a token change?

## Red flags

- Setting every token as an inline style on every component during a theme switch
- Shipping the full token graph, including unused tokens, to every page
- Reading computed styles in a loop right after switching themes, which forces layout
- Flat, unnamed tokens such as color-1 with no semantic tier
- Different token values for the same intent on the server and the client

## Challenges

1. **`tokenBundleSize`**: sum only the tokens a page actually references from the graph.
2. **`ssrThemeSwitch`**: apply a theme with a class on `html` and zero inline style writes.

```bash
npx vitest run --config vitest.challenges.config.ts 40-design-tokens-perf
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/40-design-tokens-perf).

## Go further

- [Chapter 04](../04-layout-thrashing/) (layout thrashing): why per-node writes force layout
- [Chapter 41](../41-theming-runtime-cost/) (theming runtime cost): avoiding the flash before the theme applies
- [Chapter 26](../26-ssr-hydration/) (SSR and hydration): class-based themes in server HTML
- [Chapter 35](../35-rtl-reflow-layout/) (RTL and reflow layout): logical spacing tokens
