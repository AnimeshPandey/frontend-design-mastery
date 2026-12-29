# 184 · Popover Placement

> Level: L5 · Part 3 · Builds on: 14, 170

## The problem

A menu is placed under its button with two lines: `top = button.bottom` and `left = button.left`. It works on the developer's screen. Then the button sits near the bottom edge and half the menu is below the window. Someone opens it inside a scrolling panel and the panel cuts it off. A designer adds a hover `transform` to the card around it and the menu jumps to the wrong place.

The demo counts the first one. It puts a 240 by 300 menu next to a button at 578 places on a 400 by 700 screen. Always opening below leaves the menu partly off screen in 416 of them. Flipping above when there is no room below still leaves 272, because flipping does nothing about the sides. Flip, size and shift together leave 0.

## How it works

![Diagram: Flip, then Size, then Shift](diagram.svg)

**Flip.** `room` measures the free space on a side, less the gap and padding. `place` keeps the side used last time while the menu still fits there, then tries the preferred side and its opposite. When neither fits it takes the roomier one, and stays on the last side until the other has 48 px more, so a tall menu does not flap either.

**Size.** The menu is capped to the room on that side, and `maxHeight` or `maxWidth` tells you it must now scroll. Flip goes first: a menu that could have opened in full above should not be squeezed below.

**Shift.** The menu slides along the other axis until it is inside the boundary, and stops where it would no longer touch the button. `arrow` is measured after the slide, so it still points at the middle of the button, unless that would put it within 12 px of a corner.

**Choose the boundary.** The screen is not the limit when a scrolling panel clips the menu. `clippingRect` intersects the viewport with every clipping ancestor. In the demo, measuring against the viewport opens the menu below and the panel cuts it; measuring against the panel opens it above, 192 px tall.

**Update without flapping.** A scroll can move the button back and forth across the point where the menu stops fitting. Forgetting the side, the demo's menu changes side 7 times in 8 updates. Remembering it, once. Pass the natural size every time: if you pass back the capped size, the menu stays 322 px tall when 500 px has become free.

**Write the right numbers.** An ancestor with a `transform`, `filter` or `contain: paint` becomes the containing block, even for `position: fixed`. `toContainingBlock` subtracts its origin.

**Or do not clip at all.** An element opened with the `popover` attribute, or a modal `dialog`, goes into the top layer. It is laid out as a sibling of the root, so ancestors neither clip it nor move its containing block. You still have to place it.

## The code

- [`clippingRect`, `overflow` and `room`](popover-placement.ts): measuring
- [`basePosition`](popover-placement.ts): side and alignment, mirrored right to left
- [`place`](popover-placement.ts): flip, size, shift, arrow and hidden
- [`toContainingBlock`](popover-placement.ts): viewport numbers to local ones

## Run it

```bash
npx tsx chapters/part-03/184-popover-placement/demo.ts
npx vitest run chapters/part-03/184-popover-placement
```

<!-- demo-output:start -->
```text
MODEL: rectangles in viewport coordinates, a 400 by 700 viewport and a 240 by 300 menu
[1/4] One button, many places on the screen
rule                            positions where the menu leaves the screen
------------------------------  ------------------------------------------
always below, centred           416                                       
flip above when below is short  272                                       
flip, size and shift            0                                         

RESULT: 578 anchor positions tried
[2/4] The room is smaller than the screen
boundary              side    x    y    height  cut off by the panel
--------------------  ------  ---  ---  ------  --------------------
the viewport          bottom  160  348  300     yes                 
the panel that clips  top     120  100  192     no                  

RESULT: measured against the panel the menu scrolls inside 192 px
[3/4] Updating on every scroll event
anchor y  forgets the side  remembers it
--------  ----------------  ------------
340       bottom            bottom      
356       top               top         
344       bottom            top         
358       top               top         
346       bottom            top         
360       top               top         
342       bottom            top         
354       top               top         

RESULT: side changes in 8 updates: forgetting 7, remembering 1
        feeding the capped size back leaves the menu 322 px tall where 500 px is free
[4/4] A transformed card around the popover
what is written to left and top  where it lands  wanted 
-------------------------------  --------------  -------
viewport numbers                 60, 348         20, 248
numbers moved into the card      20, 248         20, 248

RESULT: position: fixed measures from the transformed card, not from the viewport
```
<!-- demo-output:end -->

## Trade-offs

CSS can now do much of this. With anchor positioning you name an anchor, place the popover with `position-area`, list fallbacks in `position-try-fallbacks` and hide it with `position-visibility`, and the browser keeps it in place while the page scrolls with no script. MDN marks `position-area`, `position-try-fallbacks` and `position-visibility` Baseline newly available since January 2026. Other parts arrived later, so check each property you use, and give older browsers a fallback: a plain position or a library. Code like this chapter's is still useful when the choice depends on something CSS cannot ask, such as the side that shows the most items of a list. A library such as Floating UI covers scroll containers, transforms and resize observation that a hand written version meets one bug at a time. The top layer solves clipping and stacking, and not placement.

**Model limits:** rectangles are given, so nothing reads the DOM, watches scroll or resize, or follows an element that moves for another reason; `toContainingBlock` ignores scaled and rotated ancestors and the containing block's own scrolling; the on screen keyboard changes the visual viewport, which you would pass in as the boundary; browsers have their own rules for which fallback to remember.

## How it's done in production

- [CSS Anchor Positioning](https://drafts.csswg.org/css-anchor-position-1/): fallback options and the last successful one
- [MDN: `position-try-fallbacks`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/position-try-fallbacks): flipping in CSS
- [MDN: containing block](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Display/Containing_block): which ancestors capture a fixed element
- [CSS Positioned Layout 4: the top layer](https://drafts.csswg.org/css-position-4/#top-layer): why popovers escape clipping
- [Floating UI: `flip`](https://floating-ui.com/docs/flip) and [`size`](https://floating-ui.com/docs/size): the same steps and the order to run them in
- [MDN: `VisualViewport`](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport): what is really visible on a phone

## Interview angle

1. A dropdown is cut off inside a card. What are your options? *Hint:* Find what clips it before reaching for `z-index`. *Follow-up:* What do you lose by moving the menu to the end of `body`?
2. `position: fixed` puts your menu in the wrong place in one page only. Why? *Hint:* Something above it became its containing block. *Follow-up:* Which properties do that?
3. In what order do you flip, shift and resize, and why? *Hint:* Try for the full size before making anything smaller. *Follow-up:* When would you shift first?
4. The menu jumps between above and below while the user scrolls. Fix it. *Hint:* The choice has no memory. *Follow-up:* When should it be allowed to change?
5. The list filters as the user types and gets shorter. Should it flip back? *Hint:* A menu that moves under the pointer causes wrong clicks. *Follow-up:* What would you fix at the moment of opening?
6. What should happen when the button scrolls out of view? *Hint:* A menu attached to nothing is confusing. *Follow-up:* What happens to focus if you hide it?
7. Would you use CSS anchor positioning today? *Hint:* Ask which browsers the users have and what the fallback looks like. *Follow-up:* What can it not express?
8. How do you test placement? *Hint:* Rules as pure functions, then a few real browsers with scroll containers. *Follow-up:* What does a unit test with fake rectangles miss?

## Red flags

- Raising `z-index` to fix a menu that is clipped
- Choosing the side once, from the screen size, and never checking the room
- Measuring the capped popover and using that as its natural size
- Recalculating on every scroll event with a fresh layout read for each item
- A menu taller than the screen that cannot scroll
- An arrow that stays in the middle after the popover has shifted

## Challenges

1. **`autoSide`**: given the anchor, the popover's natural size, the boundary and `{ gap, padding }`, return the side that shows the largest area of the popover. Break ties in the order bottom, top, right, left.
2. **`transformOrigin`**: given a `Placed` result, return the CSS `transform-origin` as `"Xpx Ypx"`, on the edge that faces the anchor and at the arrow, so an opening animation grows from the button.

```bash
npx vitest run --config vitest.challenges.config.ts 184-popover-placement
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/184-popover-placement).

## Go further

- [Chapter 14](../14-selection-and-focus/) (selection and focus): where focus goes when the menu opens and closes
- [Chapter 170](../../part-27/170-stacking-order/) (stacking order): why `z-index` could not save it
- [Chapter 182](../182-tree-view-selection/) (tree view): the keyboard model for a list inside a popover
- [Floating UI: `autoUpdate`](https://floating-ui.com/docs/autoupdate): every event that can move the anchor
