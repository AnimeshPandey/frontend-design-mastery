# 163 · Flex Item Sizing

> Level: L5 · Part 16 · Builds on: 70

## The problem

A file row has a long file name and a Download button. On a narrow screen the button is pushed off the side, although both items have `flex-shrink: 1`. Someone adds `flex: 1` to the name, which changes nothing, and then `max-width: 200px`, which cuts the name short on wide screens too. In the demo a 420 px name and a 100 px button in 360 px overflow by 160 px.

Flexbox is not guessing. It runs a short algorithm with one rule most people do not know: by default an item will not shrink below the smallest size its content can take. An interviewer who asks "why does this overflow?" or "what is the difference between `flex: 1` and `flex: auto`?" is asking for that algorithm.

## How it works

![Diagram: flex base size, then clamp to min and max, then share free space](diagram.svg)

Each item starts at its **flex base size**: `flex-basis`, or if that is `auto` its width, or if that is `auto` too the size of its content. Clamped to `min-width` and `max-width`, this is its **hypothetical size**. If the hypothetical sizes add up to less than the line, items grow by `flex-grow`; otherwise they shrink by `flex-shrink`.

`resolveLine` then does what the specification's "Resolving Flexible Lengths" does:

1. Freeze items that cannot flex in that direction.
2. Share the free space among the rest. Growing is in proportion to `flex-grow`. Shrinking is in proportion to `flex-shrink` **times the base size**, so in the demo bases of 400 and 200 px shrink to 200 and 100, not to 250 and 50.
3. Clamp each item to its minimum and maximum. If clamping made the items larger in total, freeze those raised to a minimum; if smaller, freeze those cut to a maximum; if the total change is zero, freeze them all.
4. Repeat with what is left until every item is frozen.

`flex: 1` sets a basis of zero (browsers report `0%`), so items with equal factors come out equal unless a minimum or a maximum stops one. `flex: auto` starts from the content, so bigger content stays bigger: 100, 180 and 320 px in the demo against 170, 170 and 260.

`min-width` on a flex item is `auto` by default, not zero. For an item that does not scroll, that means the content's smallest size, capped by a specified `width` and by `max-width` (`autoMinimum`). `min-width: 0` removes the floor, and so does an `overflow` that makes the item a scroll container: `hidden`, `auto` or `scroll`, but not `clip`.

**Engines differ on small factors.** When the factors add up to less than 1, Chromium and Firefox follow the specification. WebKit does not always: in the Playwright build of WebKit 27.2, 18 of 1,000 random rows with factors such as 0.2 and 0.5 came out different. Keep factors at 1 or more if a layout must match everywhere.

## The code

- [`resolveLine`](flex-item-sizing.ts): the share out, with a record of each round
- [`autoMinimum`](flex-item-sizing.ts): the floor that `min-width: auto` gives
- [`naiveLine`](flex-item-sizing.ts): the equal split most people picture, for comparison

The browser lab builds random rows and compares every width with the model, to a tenth of a pixel. With whole number factors the 1,000 rows must all match:

```bash
npx playwright test chapters/part-16/163-flex-item-sizing
```

## Run it

```bash
npx tsx chapters/part-16/163-flex-item-sizing/demo.ts
npx vitest run chapters/part-16/163-flex-item-sizing
```

<!-- demo-output:start -->
```text
MODEL: one flex line, content box pixels, no padding or borders
[1/4] flex: 1 against flex: auto, three items with 40, 120 and 260 px of content in 600 px
item   content  flex: 1  flex: auto
-----  -------  -------  ----------
icon   40       170      100       
label  120      170      180       
title  260      260      320       
[2/4] Shrinking: bases of 400 and 200 px, flex-shrink 1 each, in 300 px
item    basis  equal split  browser
------  -----  -----------  -------
wide    400    250          200    
narrow  200    50           100    
[3/4] A 420 px file name and a 100 px button in 360 px
min-width of the file name  file name  button  overflow
--------------------------  ---------  ------  --------
auto                        420        100     160     
0                           260        100     0       
round with min-width: 0  space to take back  frozen   
-----------------------  ------------------  ---------
1                        160                 button   
2                        160                 file name
[4/4] 1,000 random rows: how often the equal split is wrong
rows  equal split wrong  needed a second round
----  -----------------  ---------------------
1000  673                176                  

RESULT: flex: 1 gives 170, 170, 260 px and flex: auto gives 100, 180, 320 px for the same content.
        with min-width: auto the row overflows by 160 px; with min-width: 0 it fits.
        the equal split gets 673 of 1,000 random rows wrong; 176 rows needed more than one round.
```
<!-- demo-output:end -->

## Trade-offs

`flex: 1` on every item gives equal columns and hides how much each one needs; a column with a long word still takes more, which surprises people who expected equal. `flex: auto` respects the content and lets one long label take most of the row. `min-width: 0` stops the overflow and hands you a new job: the text now needs `overflow: hidden` with `text-overflow: ellipsis`, or wrapping, and a way to read what was cut. `flex-shrink: 0` protects a button or an icon and moves the squeeze to its neighbours. When rows must line up across the page, grid states the column sizes once, while flex sizes each line on its own.

**Model limits:** one line, horizontal, content box sizes with no padding, border or margin, no aspect ratios or replaced elements, and percentages already turned into pixels. Real items also snap to the browser's layout units, so widths can differ by a fraction of a pixel.

## How it's done in production

- [CSS Flexbox Level 1: resolving flexible lengths](https://www.w3.org/TR/css-flexbox-1/#resolve-flexible-lengths): the algorithm `resolveLine` follows step by step
- [CSS Flexbox Level 1: automatic minimum size](https://www.w3.org/TR/css-flexbox-1/#min-size-auto): why an item will not shrink below its content, and when it may
- [CSS Flexbox Level 1: common values of flex](https://www.w3.org/TR/css-flexbox-1/#flex-common): what `initial`, `auto`, `none` and a single number expand to
- [MDN: `flex`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/flex): the shorthand and its keywords with examples
- [web-platform-tests: CSS flexbox](https://github.com/web-platform-tests/wpt/tree/master/css/css-flexbox): the shared tests browsers are checked against

## Interview angle

1. Two items with `flex-shrink: 1` and bases of 400 and 200 px sit in 300 px. How wide is each? *Hint:* Shrinking is weighted by the basis: 200 and 100, not 250 and 50. *Follow-up:* What changes if the narrow one has `min-width: 150px`?
2. What is the difference between `flex: 1` and `flex: auto`? *Hint:* The basis: zero against the content size, which gave 170, 170, 260 against 100, 180, 320 in the demo. *Follow-up:* Which would you use for a tab bar?
3. A long word makes a flex child overflow its container. Why, and what fixes it? *Hint:* `min-width: auto` keeps it at its content's smallest size; `min-width: 0` on the item removes the floor. *Follow-up:* What else must change so the text stays readable?
4. Why does `overflow: hidden` on a flex item sometimes fix an overflow? *Hint:* A scroll container's automatic minimum is zero. *Follow-up:* What can it cut off that you did not mean to?
5. Items have `flex-grow: 0.25` each and there are two of them. How much spare space do they take? *Hint:* Half: factors that add up to less than 1 take only that share. *Follow-up:* Where would that be useful?
6. Why can the algorithm need more than one round? *Hint:* Clamping one item to a limit changes the space left for the others: 176 of 1,000 random rows did. *Follow-up:* Why does it always finish?
7. A column layout with `flex: 1` will not scroll inside a fixed height page. What is happening? *Hint:* The same automatic minimum works on height in a column, so the child grows to its content; `min-height: 0` lets it shrink and scroll. *Follow-up:* Which element gets `overflow: auto`?
8. When would you use grid instead of flex for a row? *Hint:* When columns must align across rows, or the sizes belong to the container and not to each item. *Follow-up:* Why can `1fr` overflow too, and what does `minmax(0, 1fr)` change?

## Red flags

- A fixed pixel width added to stop a flex overflow
- "`flex-shrink: 1` shrinks everyone by the same amount"
- `overflow: hidden` added until it works, with no idea what is now clipped
- `flex: 1` used where the content should decide the size
- `!important` on a width inside a flex row

## Challenges

1. **`parseFlex`**: take a `flex` shorthand such as `"2 30px"` and return `{ grow, shrink, basis }` with what was left out filled in the way browsers compute it, including `initial`, `auto` and `none`.
2. **`flexLines`**: given items with a basis and optional `min` and `max`, a container width and a gap, return which item indexes share each line under `flex-wrap: wrap`.

```bash
npx vitest run --config vitest.challenges.config.ts 163-flex-item-sizing
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/163-flex-item-sizing).

## Go further

- [Chapter 04](../../part-01/04-layout-thrashing/) (layout thrashing): what it costs to read sizes back while writing styles
- [Chapter 70](../70-css-architecture-at-scale/) (CSS architecture at scale): keeping layout rules from fighting each other
- [CSS Flexbox Level 1: flex lines](https://www.w3.org/TR/css-flexbox-1/#algo-line-break): how wrapping chooses which items share a line
