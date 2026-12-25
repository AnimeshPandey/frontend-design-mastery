# 38 · Canvas Virtual Grid

> Level: L4 · Part 11 · Builds on: 11, 27

> 100k cells windowed draw/hit-test.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/38-canvas-virtual-grid/). Bug cases on this topic: [Focus Traps That Don't Trap Keyboard Users](https://frontendcasebook.com/focus-trap-modal/), [axe in CI Without Noise](https://frontendcasebook.com/accessibility-axe-ci/).
<!-- casebook:end -->

## The problem

A spreadsheet or data grid with 100,000 cells should not mount one DOM node per cell, because memory, style and layout cost grow with the dataset. A canvas draws pixels instead of elements, so cost follows the viewport, but you lose what the DOM provides for free: hit testing, focus, text selection and screen reader access. You have to rebuild those yourself.

## How it works

![Diagram: DOM 100k, then canvas, then draws](diagram.svg)

`windowGrid(input)` takes the grid size, cell size, viewport, scroll offsets and an overscan margin (one cell by default) and returns the visible `rowStart`, `rowEnd`, `colStart` and `colEnd` ranges, the number of `drawCalls` for that window, and `domNodesIfMounted` for comparison. `hitTest(input, x, y)` converts a pixel position back into a `{ row, col, id }`. The demo's 100,000-cell grid needs 100,000 DOM nodes if mounted, but a canvas draws 324 cells, rows 99 to 125 and columns 4 to 15 including the overscan, and a click at (40, 30) resolves to cell `101:5`. The window ends at the cell holding the last visible pixel, so a viewport that starts partway into a cell still draws the partly visible row and column at its far edge.

The third comparison asks what to redraw while the grid scrolls. `flings` produces a minute of vertical flings at 60 fps, 2293 frames that move, and `scrollRun` counts the draws each frame needs, with the canvas backing store at a device pixel ratio of 2. Redrawing every visible cell cost 250 to 260 draws on every frame. Copying the canvas onto itself shifted by the scroll distance and drawing only the strip of rows that scrolled into view cost 15 draws on average and 41 at worst, with the same 7.3 MiB canvas. Caching 256 px tiles cost 17 draws on average, one image per visible tile, but a frame that met uncached tiles drew 556, and 48 tiles held 48 MiB.

## The code

- [`windowGrid`](canvas-virtual-grid.ts), [`hitTest`](canvas-virtual-grid.ts)

## Run it

```bash
npx tsx chapters/part-11/38-canvas-virtual-grid/demo.ts
npx vitest run 38-canvas-virtual-grid
```

<!-- demo-output:start -->
```text
SIMULATION: 100k cells — DOM node cap vs windowed canvas draws
[1/3] Window
strategy                 nodes_or_draws
-----------------------  --------------
DOM all cells            100000
canvas window drawCalls  324
[2/3] Hit-test
  click (40,30) → id=101:5 row=101 col=5
  window rows [99,126) cols [4,16)
[3/3] One minute of flings at 60 fps over 1000 rows: draws per scrolling frame and memory at DPR 2
on scroll                                mean draws  p95 draws  worst frame  canvas or tile memory MiB
---------------------------------------  ----------  ---------  -----------  -------------------------
redraw every visible cell                260         260        260          7.3
copy the canvas, draw the exposed strip  15          31         41           7.3
cached 256 px tiles, up to 48            17          16         556          48

RESULT: DOM 100000 vs canvas draws 324; hit 101:5.
        100k cells stay interactive without 100k DOM nodes.
        2293 scrolling frames: full redraw 260 mean, 260 worst; copy and strip 15 mean, 41 worst; tiles 17 mean but 556 worst and 48 MiB against 7.3.
```
<!-- demo-output:end -->

## Trade-offs

Canvas wins when many simple cells are visible at once, because one draw per cell avoids per-node style and layout work and gives full control over rendering. The DOM wins on accessibility, text selection, find-in-page, browser zoom and developer tooling. A virtualized DOM grid (chapter 11) is usually enough while hundreds, not thousands, of cells are visible, and a canvas grid needs an accessible mirror and careful handling of device pixel ratio.

For scrolling, reuse the pixels you already have: a self-copy plus the exposed strip keeps every frame small without caching extra pixels. Tile caches smooth the average but turn cache misses into spikes, and their memory grows with the square of the device pixel ratio.

**Model limits:** fixed cell sizes, with draw calls counted rather than timed; it omits text measurement, accessibility of canvas content and frozen rows or columns. The scroll comparison only scrolls vertically, treats an image copy and a cell draw as one draw each, and does not prefetch tiles.

## How it's done in production

- MDN [Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API): the 2D drawing model this chapter windows
- MDN [Optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas): layering, dirty regions and avoiding state changes
- MDN [`devicePixelRatio`](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio): scaling the backing store for crisp text
- MDN [`OffscreenCanvas`](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas): moving drawing off the main thread

## Interview angle

1. When do you choose canvas over the DOM for a grid? *Hint:* When thousands of simple cells are visible at once: the demo's grid would need 100,000 DOM nodes and the canvas drew 324 cells. *Follow-up:* What do you give up in accessibility?
2. How do you make a canvas grid usable with a screen reader? *Hint:* Keep a DOM mirror of the focused and visible cells with roles and labels, for example as the canvas's fallback content, which stays focusable but is not drawn (challenge 2 builds the focused cell's part). *Follow-up:* How do you keep the mirror in sync cheaply?
3. What should a canvas grid redraw while scrolling? *Hint:* Not everything: a full redraw cost 250 to 260 draws every frame, while copying the canvas and drawing the exposed strip cost 15 on average. *Follow-up:* When does the copy trick stop working?
4. Do tile caches make scrolling smoother? *Hint:* On average (17 draws per frame), but a frame that met uncached tiles drew 556, and 48 tiles held 48 MiB at DPR 2. *Follow-up:* How would you prefetch tiles to hide the spikes?
5. How do you handle device pixel ratio? *Hint:* Scale the backing store and the context by `devicePixelRatio` and keep the CSS size: at DPR 2 an 800 by 600 canvas holds 7.3 MiB. *Follow-up:* What changes when the user zooms the page?
6. How do dirty rectangles reduce redraw cost? *Hint:* Track which cells changed and redraw only their rectangles (challenge 1). *Follow-up:* When is a full redraw cheaper?
7. How does hit testing map a pointer to a cell? *Hint:* Add the scroll offset to the pixel position and divide by the cell size: the click at (40, 30) resolved to cell `101:5`. *Follow-up:* What changes with variable row heights?
8. How does a canvas grid compare with a virtualized DOM grid (chapter 11)? *Hint:* The DOM grid keeps accessibility, selection and find-in-page for the cells it mounts, at a cost per visible node; canvas costs per draw and needs its own semantics. *Follow-up:* Which would you pick for 20,000 visible cells?

## Red flags

- Drawing an entire off-screen dataset into the canvas instead of only the visible window
- A canvas grid with no accessible mirror or keyboard model
- Ignoring devicePixelRatio, which makes text blurry on high-density screens
- Redrawing the whole canvas for a single changed cell
- Rebuilding the hit-test index on every pointer move

## Challenges

1. **`dirtyDraw`**: redraw only the changed cells, so three dirty cells cost three draw calls.
2. **`createA11yMirror`**: expose the focused cell through a screen reader mirror whose `announcement()` names its row and column.

```bash
npx vitest run --config vitest.challenges.config.ts 38-canvas-virtual-grid
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-11/38-canvas-virtual-grid).

## Go further

- [Chapter 11](../../part-03/11-virtualized-list/) (virtualized list): the DOM windowing alternative
- [Chapter 14](../../part-03/14-selection-and-focus/) (selection and focus): the keyboard model the mirror needs
- [Chapter 27](../../part-06/27-web-workers/) (web workers): the worker thread an OffscreenCanvas can draw from
- [Chapter 41](../../part-12/41-theming-runtime-cost/) (theming runtime cost): the theme and contrast rules drawn cells must follow too
