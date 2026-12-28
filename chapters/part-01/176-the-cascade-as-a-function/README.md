# 176 · The Cascade as a Function

> Level: L4 · Part 1 · Builds on: 03

## The problem

Meera adds `class="text-white"` to a button and the text stays grey. The utility is the last rule in the file, so it "should" win. The card's `.card .btn` has two classes and the utility has one, so it loses before order is ever looked at.

She adds `!important`. A month later a theme needs grey again and adds a second `!important`. The cascade is a sort with several keys, and each fix like this jumps to an earlier key and leaves no room above it.

## How it works

![Diagram: declarations, then sort, then winner](diagram.svg)

For one property on one element, the browser collects every declaration that applies and sorts them. It asks these questions in this order and stops at the first one that separates two declarations.

1. **Origin and importance.** From strongest: transitions, `!important` browser defaults, `!important` user styles, `!important` author styles, animations, normal author styles, normal user styles, browser defaults.
2. **Context.** Styles from inside and outside a shadow tree. For normal rules the outer one wins, for `!important` rules the inner one.
3. **Style attribute.** A declaration in `style=""` beats one from a selector of the same importance.
4. **Layer.** A later layer beats an earlier one, and styles in no layer beat every layer. For `!important` the order turns around.
5. **Specificity.** IDs, then classes, attributes and pseudo-classes, then types and pseudo-elements.
6. **Scope proximity.** With `@scope`, the rule whose scope root is fewer steps above the element wins.
7. **Order.** The last one wins.

Layers are ordered by where each name first appears. `@layer reset, base, components;` at the top of a file fixes the order whatever order the rules arrive in. A sublayer such as `components.button` is ordered inside its parent, and the parent's own styles count after all of them.

For specificity, `:is()`, `:not()` and `:has()` take the value of the most specific selector in their list, and `:where()` counts as zero. So `:is(#app, main) .btn` counts the same as `#app .btn` even where it matched through `main`.

## The code

- [`winner`](the-cascade-as-a-function.ts): the declaration that applies
- [`compare`](the-cascade-as-a-function.ts): which of two is stronger, and at which question
- [`lostAt`](the-cascade-as-a-function.ts): the question a declaration lost on
- [`specificityOf`](the-cascade-as-a-function.ts): the three counts for a selector

## Run it

```bash
npx tsx chapters/part-01/176-the-cascade-as-a-function/demo.ts
npx vitest run 176-the
npm run labs -- 176-the
```

The lab writes 400 random style sheets with layers, `!important`, `@scope`, style attributes and animations, and checks that the model picks the same colour as a real browser.

<!-- demo-output:start -->
```text
MODEL: a utility class should make the button text white
[1/3] No layers: the component selector has two classes, the utility has one
the style sheet                who wins  the utility lost at
-----------------------------  --------  -------------------
component first, utility last  button    specificity        
utility marked !important      utility   it won             
[2/3] Two layers: components, then utilities
the style sheet                    who wins     the utility lost at
---------------------------------  -----------  -------------------
utility in its layer               utility      it won             
... and an unlayered element rule  third party  layer              
... the component uses !important  button       layer              
[3/3] Things that are not selectors
the style sheet                    who wins         the utility lost at
---------------------------------  ---------------  -------------------
a style attribute                  style attribute  style attribute    
an animation that holds colour     animation        importance         
... against an !important utility  utility          it won             
Specificity
selector              ids, classes, types
--------------------  -------------------
.card .btn            0, 2, 0            
#app .btn             1, 1, 0            
:where(#app) .btn     0, 1, 0            
:is(#app, main) .btn  1, 1, 0            
button:not(.a, .b.c)  0, 2, 1            

RESULT: specificity is the fifth question the cascade asks, not the first.
        layers are asked earlier, and !important turns their order around.
```
<!-- demo-output:end -->

## Trade-offs

Layers let a team decide once which kind of style beats which, so that selectors can stay short. The catch is that unlayered styles beat all normal layered ones. A third party style sheet that you add without a layer will win over your whole layered system. Put it in an early layer with `@import url("vendor.css") layer(vendor);`, and search it for `!important` first, because in an early layer those rules beat yours.

`!important` in an early layer is stronger than `!important` in a later one. That suits a small reset or an accessibility rule that nothing should override, and surprises anyone who expects the later layer to win.

`:where()` makes defaults that any class can override. Used everywhere, it leaves order as the only thing deciding between rules, which is hard to read in a large codebase.

**Model limits:** one property on one element, with rules that already match it. It does not model the context step for shadow trees, user or browser style sheets, transitions, shorthands, inheritance or `revert-layer`. `specificityOf` reads one complex selector and does not handle namespaces, `::part()`, `::slotted()` or nesting with `&`.

## How it's done in production

- W3C, [CSS Cascading and Inheritance Level 6](https://www.w3.org/TR/css-cascade-6/): the sort order, with scope proximity
- W3C, [Selectors Level 4](https://www.w3.org/TR/selectors-4/): how specificity is counted
- MDN, [`@layer`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer): widely available since March 2022
- MDN, [`@scope`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@scope): newly available since March 2026, so check your browser support
- MDN, [`@import`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@import): putting a whole file in a layer
- Chrome, [DevTools CSS reference](https://developer.chrome.com/docs/devtools/css/reference): seeing cascade layers and overridden declarations

## Interview angle

1. In what order does the cascade decide? *Hint:* Importance first, order last, specificity near the end. *Follow-up:* Where do animations sit?
2. A utility class loses to `.card .btn`. How do you fix it without `!important`? *Hint:* Lower one side or move to layers. *Follow-up:* What does `:where()` change?
3. What happens to `!important` across layers? *Hint:* The order of the layers turns around. *Follow-up:* Why would a reset want that?
4. What is the specificity of `:is(#app, main) .btn`? *Hint:* The strongest item in the list. *Follow-up:* And with `:where()`?
5. Why can you not override an animated property with a normal rule? *Hint:* Animations are an origin of their own. *Follow-up:* What would override it?
6. How do you adopt layers in an old codebase? *Hint:* Normal unlayered styles beat every layer. *Follow-up:* What moves first?
7. Two `@scope` rules have equal specificity. Which wins? *Hint:* The nearer root, before order. *Follow-up:* What if one rule is not scoped?
8. A style in a `style` attribute cannot be overridden from your style sheet. Is that always true? *Hint:* Importance is asked before anything else. *Follow-up:* When is that a fair use of `!important`?

## Red flags

- Saying specificity is the first thing the browser compares
- Adding `!important` without asking which question the rule lost on
- Believing that the last rule in the file always wins
- Adding layers and leaving third party styles unlayered
- Stacking IDs or repeated classes to force a win

## Challenges

1. **`ranking`**: given a sheet, return the names of all declarations from the winner down.
2. **`pointlessImportant`**: return the names of `!important` declarations where removing the `!important` would leave the same winner.

```bash
npx vitest run --config vitest.challenges.config.ts 176-the
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-01/176-the-cascade-as-a-function).

## Go further

- [Chapter 70](../../part-16/70-css-architecture-at-scale/) (CSS architecture at scale): choosing layers and conventions for a team
- [Chapter 170](../170-stacking-contexts-and-the-top-layer/) (stacking contexts): the other sort that surprises people
- [Chapter 69](../../part-16/69-web-components-and-shadow-dom/) (web components): shadow trees, where the context step applies
