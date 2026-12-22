# 69 · Web Components and Shadow DOM

> Level: L5 · Part 16 · Builds on: 40, 41, 68

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/69-web-components-and-shadow-dom/). Bug cases on this topic: [Custom Elements Lifecycle](https://frontendcasebook.com/custom-elements-lifecycle/), [Shadow DOM for Widget Isolation](https://frontendcasebook.com/shadow-dom-encapsulation/).
<!-- casebook:end -->

## The problem

A platform team ships a `<date-picker>` custom element so that apps built with different frameworks can share it. In the first app it looks fine. In the second, its navigation buttons pick up the page's padded button style, its title is upper-cased by a `.title` rule, and the day cells get the page's table padding: 14 of the page's 26 rules match elements inside the component, because a plain custom element renders into the page's DOM like any other markup. The team moves the internals into a shadow root, which fixes the leaks, and then a reporting page renders 500 date pickers, each with its own `<style>` element holding the same 1,000 bytes of CSS.

## How it works

![Diagram](diagram.svg)

`matches` is a small selector matcher (tags, classes, compounds such as `td.day` and the descendant combinator). `pageRulesReaching` lists the page rules that match any of the component's internal elements, skipping elements that sit in a shadow tree (`inShadowTree`), because selectors in the document never cross a shadow boundary, except through `::part()`. A light-DOM component receives 14 of 26 rules; a shadow root receives 0. Inheritance is different: `inheritedFromHost` lists inherited properties set on the host or its ancestors, and `color`, `font-family` and `line-height` from the page's `body` rule still reach inside, by design, so a component can match the page's typography without its layout being disturbed. Deliberate styling hooks are custom properties and `::part()`.

`styleCost` compares a `<style>` element per instance with one constructed stylesheet shared through `adoptedStyleSheets`: 500 stylesheets and 500 KB of CSS text against 1 stylesheet and 1 KB.

## The code

- [`el`, `matches`, `inShadowTree`, `pageRulesReaching`](web-components-and-shadow-dom.ts): which page rules reach a component's internals
- [`inheritedFromHost`, `INHERITED`, `styleCost`](web-components-and-shadow-dom.ts): what still crosses the boundary, and the cost of per-instance styles

## Run it

```bash
npx tsx chapters/part-16/69-web-components-and-shadow-dom/demo.ts
npx vitest run 69-web-components-and-shadow-dom
```

<!-- demo-output:start -->
```text
MODEL: a <date-picker> with 11 internal elements, inside a page with 26 global CSS rules
[1/2] Which page rules reach the component's insides
design                            page rules matching internal elements  inherited properties from the page
--------------------------------  -------------------------------------  ----------------------------------
light DOM (plain custom element)  14                                     color, font-family, line-height
shadow root                       0                                      color, font-family, line-height
  leaking into light DOM: *, button, input, table, td, h2, span, .title, .icon, .active, main button, .page h2, .card .title, header h2
[2/2] 500 date pickers on one page, each with 1,000 bytes of component CSS
strategy                    stylesheets parsed  CSS text held
--------------------------  ------------------  -------------
style element per instance  500                 500 KB
one adopted stylesheet      1                   1 KB

RESULT: 14 of 26 page rules leak into a light-DOM component and 0 into a shadow root; 3 inherited properties (color, font-family, line-height) still cross, by design.
        500 instances parse 500 stylesheets (500 KB) with a style element each, 1 (1 KB) with one adopted stylesheet.
```
<!-- demo-output:end -->

## Trade-offs

A shadow root gives real style and DOM encapsulation, which is what a component shared across apps and frameworks needs, but it also blocks what consumers legitimately want: page-level resets, utility classes and theme selectors no longer apply, so the component must expose custom properties and parts, and every new styling need becomes an API change (chapter 68). Shadow DOM also complicates things outside styling: `id` references such as `aria-labelledby` cannot cross the boundary (Chrome and Edge 152 added a shadow-root `referenceTarget` that forwards them, but Firefox and Safari have it only behind a flag); forms ignore inputs inside a shadow root, so the element itself must be form-associated through `ElementInternals` to submit a value; and server rendering needs declarative shadow DOM. Light-DOM custom elements avoid all of that and work well inside one app with one stylesheet, at the cost of the leaks shown above. An adopted stylesheet is parsed once however many shadow roots share it; a `<style>` per instance is simpler to write and some engines (Blink, WebKit) reuse the parsed sheet for identical text, but every instance still carries its own `<style>` element and CSS text.

**Model limits:** selectors limited to tags, classes and descendants, with no specificity, cascade order, `:host` or `::slotted`; style cost counts stylesheets and bytes, not parse or style-recalculation time, and ignores engines that deduplicate identical `<style>` text.

## How it's done in production

- [MDN: using shadow DOM](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM): attaching a shadow root, encapsulation and what crosses the boundary
- [MDN: `adoptedStyleSheets`](https://developer.mozilla.org/en-US/docs/Web/API/Document/adoptedStyleSheets): sharing one constructed stylesheet between a document and its shadow roots
- [MDN: `::part()`](https://developer.mozilla.org/en-US/docs/Web/CSS/::part) and [MDN: inheritance](https://developer.mozilla.org/en-US/docs/Web/CSS/Inheritance): the deliberate styling hooks and the properties that inherit anyway
- [MDN: `ElementInternals`](https://developer.mozilla.org/en-US/docs/Web/API/ElementInternals) and [web.dev: more capable form controls](https://web.dev/articles/more-capable-form-controls): form-associated custom elements
- [WHATWG DOM: find slottables](https://dom.spec.whatwg.org/#find-slotables) and [MDN: templates and slots](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_templates_and_slots): the slot assignment algorithm and its everyday use
- [Lit: styles](https://lit.dev/docs/components/styles/) and [Lit: `adoptStyles`](https://lit.dev/docs/api/styles/#adoptStyles): a widely used web-component library that evaluates static styles once per class and applies them to each instance through `adoptedStyleSheets`

## Interview angle

1. Why use shadow DOM for a component shared across several apps? *Hint:* Ordinary page selectors never cross a shadow boundary: 14 of 26 page rules reached the light-DOM date picker and 0 reached the shadow root. *Follow-up:* What does the component lose by doing that?
2. Which page styles still reach inside a shadow root? *Hint:* Inherited properties set on the host or its ancestors, such as color, font-family and line-height, plus custom properties. *Follow-up:* How do you stop an inherited property you do not want?
3. How should consumers customize a shadow-DOM component? *Hint:* Custom properties for values such as colours and spacing, and ::part() for named internal elements, both documented as API. *Follow-up:* What is the risk of exposing too many parts?
4. How do you avoid parsing the same CSS for every instance? *Hint:* One constructed stylesheet in adoptedStyleSheets for every instance: 1 sheet and 1 KB against 500 sheets and 500 KB. *Follow-up:* How would you update that stylesheet for a theme change?
5. How does a custom element take part in a native form? *Hint:* Declare it form-associated, use ElementInternals to set its form value and validity, and restore the default in formResetCallback. *Follow-up:* What does that give screen-reader users?
6. How do slots decide where children render? *Hint:* Each child goes to the first slot whose name matches its slot attribute, unnamed children to the default slot, and empty slots show fallback content. *Follow-up:* What happens to a child naming a slot that does not exist?
7. When are web components the wrong choice? *Hint:* Inside a single-framework app with one stylesheet, where framework components are simpler and server rendering, forms and accessibility references are easier. *Follow-up:* What changes when two frameworks must share the component?
8. How do you server-render a component that uses shadow DOM? *Hint:* Declarative shadow DOM puts the shadow root in the HTML as a template element, so it renders before scripts run. *Follow-up:* What does hydration have to reconcile?

## Red flags

- Shipping a shared component as a light-DOM custom element and patching page leaks one by one
- Using `!important` inside a component to fight the page's CSS
- A `<style>` element with identical CSS in every instance of a high-count component
- `aria-labelledby` or `for` pointing at an id on the other side of a shadow boundary
- Inputs inside a shadow root that silently drop out of form submission

## Challenges

1. **`assignSlots`**: the slot assignment algorithm: each child goes to the first slot named in its `slot` attribute, text and unnamed elements to the first default slot, children naming a missing slot stay unassigned, and a slot with nothing assigned shows its fallback.
2. **`createForm`, `createControl`**: a form-associated control: a value that the form submits under its name, `required` and custom validity that block submission, disabled and nameless controls left out, and reset back to the default value.

```bash
npx vitest run --config vitest.challenges.config.ts 69-web-components-and-shadow-dom
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/69-web-components-and-shadow-dom).

## Go further

- [Chapter 40](../../part-12/40-design-tokens-perf/) (design tokens and performance): custom properties as the theming channel into a shadow root
- [Chapter 41](../../part-12/41-theming-runtime-cost/) (theming runtime cost): what switching themes costs across many components
- [Chapter 68](../68-component-api-design/) (component API design): parts and custom properties are API and follow the same versioning rules
- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): the stronger, costlier boundary when style isolation is not enough
- [MDN: using shadow DOM](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM): the reference for everything above
