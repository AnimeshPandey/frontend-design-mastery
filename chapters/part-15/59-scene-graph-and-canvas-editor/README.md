# 59 · Scene Graph and Canvas Editor

> Level: L5 · Part 15 · Builds on: 15, 38, 57

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/59-scene-graph-and-canvas-editor/).
<!-- casebook:end -->

## The problem

A design tool, whiteboard or diagram editor draws to a canvas, and a canvas is a bitmap: it does not know which shape is under the pointer or which pixels a move changed. The editor has to answer both questions itself, for every pointer move and every drag frame. Done naively, a click scans every shape from the top and repaints the whole canvas after each change. With the demo's 100,000 rectangles, a linear hit test checks 73354 shapes per query on average (every shape when the click misses), and a full redraw repaints 100,000 shapes to move one. Shapes also sit inside rotated, scaled groups, so "is the point inside this rectangle" needs the shape's full chain of transforms.

## How it works

![Diagram](diagram.svg)

`createScene()` holds a tree of nodes. Each node has a local transform, a 2D affine matrix in canvas order (`Mat`, the same six numbers as `setTransform` and `DOMMatrix`), and shapes are rectangles of a given width and height in their own local space. A node's world transform is its parent's world transform multiplied by its local one; the scene caches world matrices and their inverses, and `setLocal` refreshes a node and its descendants. `contains(id, x, y)` maps the point into the shape's local space with the inverse matrix, so a rotated rectangle is tested exactly, and `bounds(id)` gives its axis-aligned bounding box in world space.

`createGrid(cell)` is a uniform spatial index: each shape's bounding box is listed in every 100 × 100 cell it overlaps. `hitIndexed` checks only the shapes listed in the clicked cell, newest first, so the topmost one wins: 9.14 exact checks per query, with the same answer as `hitLinear` in 500 of 500 queries. `moveShape` updates the shape's transform, moves it in the grid, and returns the shapes whose bounding boxes meet the dirty rectangle, the union of the old and new bounds. Only those need repainting: 10.22 shapes per move on average and 30 at most, instead of 100,000. `buildScene` builds 100 boards of 10 rotated, scaled groups of 100 rectangles, three levels of nesting.

## The code

- [`Mat`, `multiply`, `compose`, `invert`, `translate`, `rotate`, `scale`](scene-graph-and-canvas-editor.ts)
- [`createScene`](scene-graph-and-canvas-editor.ts)
- [`createGrid`, `indexScene`](scene-graph-and-canvas-editor.ts)
- [`hitLinear`, `hitIndexed`, `moveShape`](scene-graph-and-canvas-editor.ts)

## Run it

```bash
npx tsx chapters/part-15/59-scene-graph-and-canvas-editor/demo.ts
npx vitest run 59-scene-graph-and-canvas-editor
```

<!-- demo-output:start -->
```text
MODEL: 100,000 rectangles in 100 boards × 10 rotated, scaled groups; 3 levels of nested transforms
[1/2] 500 hit tests (half on a shape's centre, half anywhere): 256 hit a shape
hit test                     shapes checked per query  same answer as linear
---------------------------  ------------------------  ---------------------
linear scan from the top     73354                     -                    
grid index, 100 × 100 cells  9.14                      500 of 500           
[2/2] 100 single-shape moves, repainting only the dirty rectangle
redraw                              shapes repainted per move   
----------------------------------  ----------------------------
full canvas                         100,000                     
dirty rectangle (old ∪ new bounds)  10.22 on average, 30 at most

RESULT: hit testing: the linear scan checks 73354 shapes per query, the grid 9.14, same answer in 500 of 500.
        moving one shape repaints 10.22 shapes on average instead of 100,000.
```
<!-- demo-output:end -->

## Trade-offs

A uniform grid is the simplest spatial index and works well when shapes are of similar size and spread evenly; a very large shape is listed in many cells, and a crowded cell degrades towards a linear scan. A quadtree (the first challenge) adapts to clustered content at the cost of a tree to maintain, and an R-tree packs bounding boxes better still for static data. Checking bounding boxes first and the exact shape second keeps hit tests cheap, but bounding boxes of rotated shapes are loose, which is why the exact inverse-transform test is still needed. Dirty-rectangle redraws save work for small changes, but each repaint needs clipping and the shapes underneath redrawn, and when many shapes change at once (a pan or zoom) a full redraw, or caching layers in an `OffscreenCanvas`, is cheaper. Keeping the scene as plain data, separate from the canvas, is what lets undo (chapter 15) and multiplayer (chapter 57) work on shapes rather than pixels.

**Model limits:** rectangles only, no strokes, curves or text; hit testing by geometry rather than by pixel; no actual canvas drawing, so "repainted" counts shapes, not pixels or frame time. Moves only translate leaf shapes; moving a group would refresh and re-index its whole subtree. The grid cell size is fixed rather than tuned to the content.

## How it's done in production

- [MDN: optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas): layering, off-screen rendering and avoiding full redraws
- [MDN: setTransform](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/setTransform) and [MDN: DOMMatrix](https://developer.mozilla.org/en-US/docs/Web/API/DOMMatrix): the six-number affine matrix this chapter uses
- [W3C Geometry Interfaces](https://www.w3.org/TR/geometry-1/): the specification of `DOMMatrix` and `DOMRect`
- [MDN: isPointInPath](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/isPointInPath): the browser's exact hit test for paths
- [MDN: OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas): rendering cached layers or whole scenes off the main thread
- Figma, [Building a professional design tool on the web](https://www.figma.com/blog/building-a-professional-design-tool-on-the-web/): a custom renderer and document model instead of the DOM
- [tldraw: the editor](https://tldraw.dev/docs/editor): a shape store, hit testing and transforms in an open-source canvas editor
- [Konva: performance tips](https://konvajs.org/docs/performance/All_Performance_Tips.html): caching, layers and listening only where needed

## Interview angle

1. How do you know which shape is under the pointer on a canvas? *Hint:* Keep a scene graph and hit test it yourself: a spatial index picks candidates by bounding box and an exact test in the shape's local space confirms, topmost first; the demo's grid checks 9.14 shapes instead of 73354. *Follow-up:* How would you hit test a stroke a few pixels wide?
2. How do nested group transforms work? *Hint:* World transform = parent's world × local, as affine matrices; cache world matrices and inverses and refresh a subtree when a node changes. *Follow-up:* What does rotating a group cost with 10,000 children?
3. Why test the point in local space rather than against the bounding box? *Hint:* The box of a rotated shape includes corners outside the shape; map the point through the inverse world matrix and test the plain rectangle. *Follow-up:* What happens when a scale is zero?
4. Which spatial index would you pick for an editor: a grid, a quadtree or an R-tree? *Hint:* A grid is simplest for even, similar-sized content; a quadtree adapts to clusters; an R-tree packs static data best. *Follow-up:* What breaks a grid?
5. How do you avoid repainting the whole canvas on every drag frame? *Hint:* Repaint only the dirty rectangle, the union of the old and new bounds, and the shapes that meet it: 10.22 per move in the demo instead of 100,000. *Follow-up:* When is a full redraw cheaper?
6. Canvas, SVG or DOM for a whiteboard? *Hint:* DOM and SVG give hit testing, accessibility and text for free up to a few thousand nodes; canvas scales to far more shapes but you build hit testing, text and accessibility yourself. *Follow-up:* How do you make a canvas editor accessible?
7. How does undo work in a canvas editor (chapter 15)? *Hint:* Record operations on the scene data (move, resize, restyle), not pixels, and invert them. *Follow-up:* How do you group a drag's many intermediate moves into one undo step?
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
2. **`snap`**: align a moving box's left, centre or right edge (and top, middle or bottom) to the closest edge of any other box within a threshold, returning the offsets and the guide positions to draw, or `null` when nothing is close enough.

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
