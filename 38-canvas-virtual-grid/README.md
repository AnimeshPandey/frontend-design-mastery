# 38 · Canvas Virtual Grid

> Level: L4 · Part 11 · Builds on: 11, 27

> 100k cells windowed draw/hit-test.

## The problem

A spreadsheet or data grid with 100,000 cells cannot mount one DOM node per cell, because memory, style and layout cost grow with the dataset. A canvas draws pixels instead of elements, so cost follows the viewport, but you lose what the DOM provides for free: hit testing, focus, text selection and screen reader access. You have to rebuild those yourself.

## How it works

![Diagram](../assets/38-canvas-virtual-grid.svg)

`windowGrid(input)` takes the grid size, cell size, viewport and scroll offsets and returns the visible `rowStart`, `rowEnd`, `colStart` and `colEnd` ranges, the number of `drawCalls` for that window, and `domNodesIfMounted` for comparison. `hitTest(input, x, y)` converts a pixel position back into a `{ row, col, id }`. The demo's 100,000-cell grid needs 100,000 DOM nodes if mounted, but a canvas draws 324 cells for rows 99 to 126 and columns 4 to 16, and a click at (40, 30) resolves to cell `101:5`. The window ends at the cell holding the last visible pixel, so a viewport that starts partway into a cell still draws the partly visible row and column at its far edge.

## The code

- [`windowGrid`](canvas-virtual-grid.ts), [`hitTest`](canvas-virtual-grid.ts)

## Run it

```bash
npx tsx 38-canvas-virtual-grid/demo.ts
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
[3/3] What the numbers mean
  Canvas draws the viewport window; hit-test maps pixels back to cell ids.

RESULT: DOM 100000 vs canvas draws 324; hit 101:5.
        100k cells stay interactive without 100k DOM nodes.
```
<!-- demo-output:end -->

## Trade-offs

Canvas wins when many simple cells are visible at once, because one draw per cell avoids per-node style and layout work and gives full control over rendering. The DOM wins on accessibility, text selection, find-in-page, browser zoom and developer tooling. A virtualized DOM grid (chapter 11) is usually enough below tens of thousands of visible cells, and a canvas grid needs an accessible mirror and careful handling of device pixel ratio.

**Model limits:** fixed cell sizes, with draw calls counted rather than timed; it omits text measurement, device pixel ratio, accessibility of canvas content and frozen rows or columns.

## How it's done in production

- MDN [Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API): the 2D drawing model this chapter windows
- MDN [Optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas): layering, dirty regions and avoiding state changes
- MDN [`devicePixelRatio`](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio): scaling the backing store for crisp text
- MDN [`OffscreenCanvas`](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas): moving drawing off the main thread

## Interview angle

1. When do you choose canvas over the DOM for a grid? *Hint:* When thousands of simple cells are visible at once and the DOM's per-node cost dominates, and you accept rebuilding accessibility yourself. *Follow-up:* What is the cut-off in visible cells?
2. How do you make a canvas grid usable with a screen reader? *Hint:* Keep a hidden DOM mirror of the focused or visible cells with roles, labels and a live announcement, so assistive tech has something to read. *Follow-up:* How do you keep the mirror in sync cheaply?
3. How do you handle device pixel ratio and DPI scaling? *Hint:* Scale the backing store by devicePixelRatio and the context by the same factor, while keeping the CSS size unchanged for crisp text. *Follow-up:* What changes when the user zooms the page?
4. How does a canvas grid compare with a virtualized DOM grid (chapter 11)? *Hint:* A virtualized DOM grid keeps accessibility and selection at a cost per visible node, while canvas costs per draw call but needs its own semantics. *Follow-up:* Which would you pick for 20,000 visible cells?
5. How do dirty rectangles reduce redraw cost? *Hint:* Track which cells changed and clear and redraw only those rectangles, as in the challenge where 3 dirty cells cost 3 draws. *Follow-up:* When is a full redraw cheaper?
6. How does hit testing map a pointer position to a cell? *Hint:* Divide the pixel offset plus the scroll offset by the cell size to get row and column, as the demo's click resolving to cell 101:5. *Follow-up:* What changes with variable row heights?
7. How do pointer and keyboard interaction work together on a canvas? *Hint:* Pointer events hit-test to a cell and the keyboard moves the active cell, and both update the same selection state and mirror. *Follow-up:* How do you show focus on a canvas?
8. What is the memory cost of offscreen buffers? *Hint:* Each offscreen canvas holds width times height times four bytes, so cache sparingly and release buffers you no longer need. *Follow-up:* When would you move drawing to a worker?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/38-canvas-virtual-grid).

## Go further

- [Chapter 11](../11-virtualized-list/) (virtualized list): the DOM windowing alternative
- [Chapter 14](../14-selection-and-focus/) (selection and focus): the keyboard model the mirror needs
- [Chapter 27](../27-web-workers/) (web workers): OffscreenCanvas and off-thread drawing
- [Chapter 41](../41-theming-runtime-cost/) (theming runtime cost): theming pixels you draw yourself
