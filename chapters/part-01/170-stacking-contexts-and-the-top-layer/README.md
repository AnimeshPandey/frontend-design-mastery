# 170 · Stacking Contexts and the Top Layer

> Level: L4 · Part 1 · Builds on: 03

## The problem

Arjun gives a menu `z-index: 9999` and it still opens underneath the next card. He adds more nines. Nothing changes, because the card around the menu has a `transform` for its hover effect, and that transform starts a stacking context. The menu's number now counts only inside the card.

The demo puts the same menu in four cards. It ends on top in one of them.

## How it works

![Diagram: tree, then contexts, then paint order](diagram.svg)

A stacking context is a group that is painted as one piece. Inside it, the browser paints in this order: the background of the box that made the context, then child contexts with a negative `z-index`, then boxes in the normal flow, then positioned boxes and contexts at level 0 in document order, then positive levels from low to high. A child never escapes its group, whatever its number.

The `html` element makes the first context. So do a positioned box with a `z-index` other than `auto`, any `fixed` or `sticky` box, `opacity` below 1, `transform`, `filter`, `contain: paint`, `will-change` for one of these, and `isolation: isolate`. `z-index` on a box that is not positioned does nothing, unless it is a flex or grid item.

`isolation: isolate` makes a context and changes nothing you can see. It keeps a `z-index: -1` highlight above its button's colour, and it keeps a component's numbers from competing with the rest of the page.

Older material, and MDN's list on 28 December 2026, also include `container-type`. The CSS Working Group resolved in July 2024 that `container-type` does not force layout containment, which was the part that made a context. In the lab, Chromium and Firefox made none.

A modal dialog opened with `showModal`, a popover and a fullscreen element go into the top layer. It is painted above the whole document, so no `z-index` reaches it and no ancestor traps it. Among top layer boxes, the one opened last is on top. A popover opened after a modal dialog is painted above it, but it cannot be clicked or focused unless it is inside the dialog.

To debug, compare ancestors, not the two boxes. Walk up from each until they share a context. The two boxes you meet just below it decide the order.

## The code

- [`contextReason`](stacking-contexts-and-the-top-layer.ts): why a box makes a context
- [`paintOrder`](stacking-contexts-and-the-top-layer.ts): every box from bottom to top
- [`contextsAround`](stacking-contexts-and-the-top-layer.ts): the groups a box's `z-index` is inside

## Run it

```bash
npx tsx chapters/part-01/170-stacking-contexts-and-the-top-layer/demo.ts
npx vitest run 170-stacking
npm run labs -- 170-stacking
```

The lab builds random trees of overlapping boxes and checks that the model paints them in the same order as a real browser.

<!-- demo-output:start -->
```text
MODEL: boxes that overlap; which one is painted on top?
[1/3] A menu with z-index 9999 opens inside a card. The next card comes later in the page
the card has                   menu's z-index counts inside  menu above the next card
-----------------------------  ----------------------------  ------------------------
position: relative             page                          yes                     
... and a transform for hover  card                          no                      
... and opacity: 0.99          card                          no                      
... and isolation: isolate     card                          no                      
[2/3] A highlight with z-index -1 should sit behind the text and above the button's own colour
the button has              highlight
--------------------------  ---------
position: relative          hidden   
... and isolation: isolate  seen     
[3/3] A modal dialog is opened from inside the card that has the transform
dialog above a toast with z-index 2147483647: yes

RESULT: z-index 9999 put the menu on top in 1 of 4 cards; the other 3 trapped it.
        the highlight was hidden without a context on the button and seen with one.
        the modal dialog was on top: yes.
```
<!-- demo-output:end -->

## Trade-offs

A portal that moves a menu to the end of `body` escapes every trap, and the menu then loses its ancestors' styles, events in the DOM tree and natural focus order. A popover or a modal dialog reaches the top layer without moving in the DOM, which is the better default where it is supported. A scale of named `z-index` tokens keeps page level layers readable, and it cannot help a number that is stuck inside a context.

**Model limits:** boxes only, with no text, floats or inline content, and no flex or grid items. It knows positioning, `z-index`, `opacity`, `transform`, `isolation` and the top layer. `filter`, masks, blend modes, `contain` and `will-change` are not modelled, and neither is `::backdrop`. A modal dialog also makes the rest of the page inert, which the model ignores.

## How it's done in production

- MDN, [Stacking context](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Positioned_layout/Stacking_context): the list of what creates one
- W3C, [CSS 2.2, elaborate description of stacking contexts](https://www.w3.org/TR/CSS22/zindex.html): the painting order
- MDN, [Top layer](https://developer.mozilla.org/en-US/docs/Glossary/Top_layer): dialogs, popovers and fullscreen
- MDN, [`showModal`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal) and the [Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API)
- CSS Working Group, [resolution on `container-type`](https://github.com/w3c/csswg-drafts/issues/10544)
- MDN, [`isolation`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/isolation)

## Interview angle

1. A dropdown with `z-index: 9999` is under the next section. Why? *Hint:* Find the context it is inside. *Follow-up:* Name two properties that could have made it by accident.
2. What creates a stacking context? *Hint:* Position with a number, opacity, transform, isolation and more. *Follow-up:* Does `z-index` work on a static box?
3. In what order are things painted inside one context? *Hint:* Background, negative, flow, zero, positive. *Follow-up:* Where does a positioned box with `z-index: auto` go?
4. How do you find which of two elements wins? *Hint:* Climb to the shared context. *Follow-up:* What do the browser tools show you?
5. Portal, popover or a higher number? *Hint:* What each does to the DOM and to focus. *Follow-up:* What breaks when a menu is moved to `body`?
6. What is the top layer? *Hint:* Above the document, filled by certain calls. *Follow-up:* Can a toast appear above an open modal dialog?
7. A hover animation makes a badge slip behind the next card. What happened? *Hint:* The context starts when the property applies. *Follow-up:* How do you keep it stable?
8. How would you stop `z-index` fights in a design system? *Hint:* Few page layers, isolate components. *Follow-up:* Who owns the numbers?

## Red flags

- Raising a `z-index` again without finding its context
- Saying the highest number always wins
- A portal for every overlay, with no thought for focus and events
- Adding `will-change` or `translateZ(0)` widely to speed things up
- A toast layer that a modal dialog covers, with nobody aware of it

## Challenges

1. **`deciders`**: given a tree and two box names, return the two boxes that sit directly in the context they share, whose order decides which of the two names is on top. If one box is a context around the other, return the two names as given.
2. **`deadZIndexes`**: return the names of boxes whose `z-index` has no effect in this model, in document order.

```bash
npx vitest run --config vitest.challenges.config.ts 170-stacking
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-01/170-stacking-contexts-and-the-top-layer).

## Go further

- [Chapter 03](../03-critical-rendering-path/) (critical rendering path): where painting sits in a frame
- [Chapter 21](../../part-04/21-accessible-patterns/) (accessible patterns): focus and keyboard for dialogs and menus
- [Chapter 124](../../part-24/124-embeddable-widgets/) (embeddable widgets): winning on a page you do not control
