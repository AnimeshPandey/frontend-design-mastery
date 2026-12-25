# 59 · Scene Graph and Canvas Editor

> Level: L5 · Part 15 · Builds on: 15, 38, 57

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/59-scene-graph-and-canvas-editor/).
<!-- casebook:end -->

## The problem

A design tool, whiteboard or diagram editor draws to a canvas, and a canvas is a bitmap: it does not know which shape is under the pointer or which pixels a move changed. The editor has to answer both questions itself, for every pointer move and every drag frame. Done naively, a click scans every shape from the top and repaints the whole canvas after each change. With the demo's 100,000 rectangles, a linear hit test checks 73354 shapes per query on average (every shape when the click misses), and a full redraw repaints 100,000 shapes to move one. Shapes also sit inside rotated, scaled groups, so "is the point inside this rectangle" needs the shape's full chain of transforms.

## How it works

![Diagram: scene graph, then spatial index, then hit + dirty rect](diagram.svg)

`createScene()` holds a tree of nodes. Each node has a local transform, a 2D affine matrix in canvas order (`Mat`, the same six numbers as `setTransform` and `DOMMatrix`'s `a` to `f`), and shapes are rectangles of a given width and height in their own local space. A node's world transform is its parent's world transform multiplied by its local one; the scene caches world matrices and their inverses, and `setLocal` refreshes a node and its descendants. `contains(id, x, y)` maps the point into the shape's local space with the inverse matrix, so a rotated rectangle is tested exactly, and `bounds(id)` gives its axis-aligned bounding box in world space.

`createGrid(cell)` is a uniform spatial index: each shape's bounding box is listed in every 100 × 100 cell it overlaps. `hitIndexed` checks only the shapes listed in the clicked cell, newest first, so the topmost one wins: 9.14 exact checks per query, with the same answer as `hitLinear` in 500 of 500 queries. `moveShape` updates the shape's transform, moves it in the grid, and returns the shapes whose bounding boxes meet the dirty rectangle, the union of the old and new bounds. Only those need repainting: 10.22 shapes per move on average and 30 at most, instead of 100,000. `buildScene` builds 100 boards of 10 rotated, scaled groups of 100 rectangles, three levels of nesting.

**Dragging a selection.** The third comparison asks what the dirty rectangle costs when the user drags many shapes at once. `dragSelection` moves 20 selected shapes 5 px right and 3 px down in world space for 60 frames, re-indexes them each frame, and counts the shapes each redraw repaints per frame. When the 20 come from one group, one rectangle around the whole selection repaints 110.8 shapes per frame and a rectangle per moved shape 54.6: the selection is compact, so the single box only doubles the work. When the 20 are picked across the canvas, as shift-clicking shapes on different boards would, the single box spans most of the canvas and repaints 78,386.9 shapes per frame, close to a full redraw, while a rectangle per shape repaints 72.8. Lifting the selection onto an overlay canvas, the [layering MDN suggests](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas#use_multiple_layered_canvases_for_complex_scenes) when some objects move often and the rest stay still, repaints only the 20 moving shapes each frame, plus the shapes under the selection once at pick-up and once at drop: 22.3 and 22.8 per frame.

## The code

- [`Mat`, `multiply`, `compose`, `invert`, `translate`, `rotate`, `scale`](scene-graph-and-canvas-editor.ts)
- [`createScene`](scene-graph-and-canvas-editor.ts)
- [`createGrid`, `indexScene`](scene-graph-and-canvas-editor.ts)
- [`hitLinear`, `hitIndexed`, `moveShape`](scene-graph-and-canvas-editor.ts)
- [`DRAG_REDRAWS`, `dragSelection`](scene-graph-and-canvas-editor.ts)

## Run it

```bash
npx tsx chapters/part-15/59-scene-graph-and-canvas-editor/demo.ts
npx vitest run 59-scene-graph-and-canvas-editor
```

<!-- demo-output:start -->
```text
MODEL: 100,000 rectangles in 100 boards × 10 rotated, scaled groups; 3 levels of nested transforms
[1/3] 500 hit tests (half on a shape's centre, half anywhere): 256 hit a shape
hit test                     shapes checked per query  same answer as linear
---------------------------  ------------------------  ---------------------
linear scan from the top     73354                     -
grid index, 100 × 100 cells  9.14                      500 of 500
[2/3] 100 single-shape moves, repainting only the dirty rectangle
redraw                              shapes repainted per move
----------------------------------  ----------------------------
full canvas                         100,000
dirty rectangle (old ∪ new bounds)  10.22 on average, 30 at most
[3/3] Dragging 20 selected shapes 5 px right and 3 px down per frame for 60 frames: shapes repainted per frame
redraw while dragging                     20 shapes from one group  20 shapes from across the canvas
----------------------------------------  ------------------------  --------------------------------
full canvas                               100,000                   100,000
one dirty rectangle around the selection  110.8                     78,386.9
a dirty rectangle per moved shape         54.6                      72.8
selection lifted onto an overlay canvas   22.3                      22.8

RESULT: hit testing: the linear scan checks 73354 shapes per query, the grid 9.14, same answer in 500 of 500.
        moving one shape repaints 10.22 shapes on average instead of 100,000.
        dragging 20 shapes: one rectangle around them repaints 110.8 per frame from one group but 78,386.9 from across the canvas; a rectangle per shape 54.6 and 72.8; an overlay 22.3 and 22.8.
```
<!-- demo-output:end -->

## Trade-offs

A uniform grid is the simplest spatial index and works well when shapes are of similar size and spread evenly; a very large shape is listed in many cells, and a crowded cell degrades towards a linear scan. A quadtree (the first challenge) adapts to clustered content at the cost of a tree to maintain, and an R-tree packs bounding boxes better still for static data. Checking bounding boxes first and the exact shape second keeps hit tests cheap, but bounding boxes of rotated shapes are loose, which is why the exact inverse-transform test is still needed. Dirty-rectangle redraws save work for small changes, but each repaint needs clipping and the shapes underneath redrawn, and when many shapes change at once (a pan or zoom) a full redraw, or caching layers in an `OffscreenCanvas`, is cheaper. Keeping the scene as plain data, separate from the canvas, is what lets undo (chapter 15) and multiplayer (chapter 57) work on shapes rather than pixels.

For a drag, keep the dirty region as a list of rectangles, not one box around everything that changed. One box is fine while the selection is compact (110.8 shapes per frame against 54.6) but turns a scattered selection into a near-full redraw (78,386.9 against 72.8). An overlay canvas repaints the least, about 22 per frame, but it is a second bitmap, it paints the selection above every other shape until the drop, and the base layer still has to be repainted under the selection at pick-up and drop. It pays off for long drags; for a quick nudge, a rectangle per shape is simpler.

**Model limits:** rectangles only, no strokes, curves or text; hit testing by geometry rather than by pixel; no actual canvas drawing, so "repainted" counts shapes, not pixels or frame time. Moves only translate leaf shapes; moving a group would refresh and re-index its whole subtree. The grid cell size is fixed rather than tuned to the content. The drag comparison moves every selected shape by the same fixed step each frame, does not charge for clipping to many rectangles or compositing the overlay, ignores the selection's stacking order while it is on the overlay, and redraws the overlay each frame instead of caching the selection as a bitmap.

## How it's done in production

- [MDN: optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas): layering, off-screen rendering and avoiding full redraws
- [MDN: setTransform](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/setTransform) and [MDN: DOMMatrix](https://developer.mozilla.org/en-US/docs/Web/API/DOMMatrix): the six-number 2D affine matrix this chapter uses, which `DOMMatrix` holds as `a` to `f` of a 4×4 matrix
- [W3C Geometry Interfaces](https://www.w3.org/TR/geometry-1/): the specification of `DOMMatrix` and `DOMRect`
- [MDN: isPointInPath](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/isPointInPath): the browser's exact hit test for paths
- [MDN: OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas): rendering cached layers or whole scenes off the main thread
- Figma, [Building a professional design tool on the web](https://www.figma.com/blog/building-a-professional-design-tool-on-the-web/): a custom renderer and document model instead of the DOM
- [tldraw: the editor](https://tldraw.dev/docs/editor): a record store, shape APIs and screen-to-page coordinates in a source-available canvas SDK
- [Konva: performance tips](https://konvajs.org/docs/performance/All_Performance_Tips.html): caching, layers and listening only where needed

## Interview angle

1. How do you know which shape is under the pointer on a canvas? *Hint:* Keep a scene graph and hit test it yourself: a spatial index picks candidates by bounding box and an exact test in the shape's local space confirms, topmost first; the demo's grid checks 9.14 shapes instead of 73354. *Follow-up:* How would you hit test a stroke a few pixels wide?
2. How do nested group transforms work? *Hint:* World transform = parent's world × local, as affine matrices; cache world matrices and inverses and refresh a subtree when a node changes. *Follow-up:* What does rotating a group cost with 10,000 children?
3. Why test the point in local space rather than against the bounding box? *Hint:* The box of a rotated shape includes corners outside the shape; map the point through the inverse world matrix and test the plain rectangle. *Follow-up:* What happens when a scale is zero?
4. How do you avoid repainting the whole canvas on every drag frame? *Hint:* Repaint only the dirty rectangle, the union of the old and new bounds, and the shapes that meet it: 10.22 per move in the demo instead of 100,000. *Follow-up:* When is a full redraw cheaper?
5. A user shift-clicks 20 shapes on different boards and drags them. What do you repaint each frame? *Hint:* A dirty rectangle per moved shape: one rectangle around the whole selection repainted 78,386.9 shapes per frame, a rectangle per shape 72.8. *Follow-up:* How do you make the drag's 60 frames of moves one undo step (chapter 15)?
6. When would you lift a dragged selection onto an overlay canvas? *Hint:* For a long drag: the base layer is repainted only at pick-up and drop, so 20 shapes dragged for 60 frames repainted 22.3 shapes per frame against 54.6 with a rectangle per shape. *Follow-up:* What does the overlay do to the selection's stacking order, and how would you keep it?
7. Canvas, SVG or DOM for a whiteboard? *Hint:* DOM and SVG give hit testing, accessibility and text for free, but a larger DOM makes every rendering update costlier; canvas scales to far more shapes but you build hit testing, text and accessibility yourself. *Follow-up:* How do you make a canvas editor accessible?
8. How would snapping guides work while dragging? *Hint:* Compare the moving shape's left, centre and right edges with nearby shapes' edges, found through the spatial index, and snap to the closest within a threshold (the second challenge). *Follow-up:* How do you keep it fast with 100,000 shapes?

## Red flags

- Scanning every shape on every pointer move
- Repainting the whole canvas for a one-shape change
- Hit testing rotated shapes against their bounding boxes only
- Recomputing world transforms from the root on every query instead of caching them
- Storing pixels rather than scene data, so undo and collaboration have nothing to work on
- No plan for accessibility of canvas content

## Challenges

1. **`createQuadtree`**: a quadtree over a fixed area with `insert(id, box)`, `query(box)` returning every id whose box intersects, and `compared()` reporting how many boxes the last query compared; the test checks answers against brute force over 20,000 boxes and requires fewer than 400 comparisons per query on average.
2. **`snap`**: align a moving box's left, centre or right edge (and top, middle or bottom) to the closest edge of any other box within a threshold, returning the offsets and the guide positions to draw, with an offset of 0 and a `null` guide on an axis where nothing is close enough.

```bash
npx vitest run --config vitest.challenges.config.ts 59-scene-graph-and-canvas-editor
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-15/59-scene-graph-and-canvas-editor).

## Go further

- [Chapter 15](../../part-03/15-undo-redo/) (undo and redo): operations on scene data as the undo history
- [Chapter 38](../../part-11/38-canvas-virtual-grid/) (canvas virtual grid): drawing only what is visible
- [Chapter 57](../57-crdt-and-ot-basics/) (CRDT and OT basics): sharing scene edits between collaborators
- [Chapter 63](../63-map-tiles-and-spatial-rendering/) (map tiles and spatial rendering): spatial indexing and caching at map scale
- [W3C Geometry Interfaces](https://www.w3.org/TR/geometry-1/): matrix and rectangle semantics in detail
