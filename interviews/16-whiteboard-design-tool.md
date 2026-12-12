# Interview 16 · Design a whiteboard or design tool

> 45-minute frontend system design mock. Level: L5. Chapters: 15, 28, 38, 57, 59.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Board size, shape types, collaborators, zoom range, export, offline |
| Estimate | 5 | Shapes per board, frame budget, hit tests per second, sync rate |
| API and client model | 5 | Board snapshot, operation stream, scene data model |
| Component tree | 10 | Scene store, spatial index, renderer, tools, sync, undo |
| Deep dives | 15 | Rendering and redraw, hit testing, transforms, collaboration, undo |
| Wrap | 5 | Failure modes, performance metrics, accessibility |

## Clarifying questions

1. How big do boards get? → Most have a few hundred shapes; large planning boards reach 100,000 shapes.
2. Which shapes? → Rectangles, ellipses, lines and arrows, freehand strokes, sticky notes with text, images and groups.
3. Can shapes be grouped, rotated and scaled? → Yes, with groups nested inside groups.
4. How many people edit at once? → Usually under 10; workshops can have 40 people moving sticky notes.
5. What zoom range? → From 10% to 400%, with smooth pinch and wheel zoom.
6. Must it work offline? → Viewing yes; editing offline is a nice-to-have.
7. Is there export? → PNG and PDF of a selection or the whole board.
8. Do snapping and alignment guides matter? → Yes, designers expect edges and centres to snap.
9. Which devices? → Desktop browsers first, tablets with pen input second.

## Client-cost estimate

- **Frame budget:** 16 ms per frame at 60 fps; dragging must update position, hit testing and redraw well inside that.
- **Shapes:** 100,000 shapes as DOM or SVG nodes would be 100,000 elements, so the board draws to canvas and keeps its own scene data.
- **Hit tests:** pointer moves arrive about 60 to 120 times a second; each must check a handful of candidates, not every shape.
- **Redraws:** moving one shape should repaint the area it touched, not the whole board.
- **Sync:** 40 people dragging at 30 updates a second is 1,200 messages a second; positions are throttled and coalesced, and only the final position is a durable operation.

## API and client model

- `GET /v1/boards/:id` returns a snapshot of shapes, groups, z-order and the version it includes.
- `GET /v1/boards/:id/ops?after=…` returns operations after a version for reconnect.
- `POST /v1/boards/:id/ops` takes batched operations (create, update properties, delete, reorder) with client sequence numbers.
- A WebSocket carries remote operations plus a throttled presence channel for cursors and in-progress drags.
- Client state: shapes as plain data with local transforms and a parent group, cached world transforms, a spatial index of bounding boxes, the selection, the tool state, the outbox and a per-user undo stack.

## Component tree

```text
BoardRoute
  SceneStore (shapes, groups, z-order, world transforms)
    SpatialIndex (grid or quadtree of bounding boxes)
    SyncEngine (outbox, acknowledgements, reconnect replay)
  CanvasRenderer (layers, dirty rectangles, devicePixelRatio)
  ToolController (select, draw, text, pan, zoom, snapping guides)
  SelectionOverlay (handles, rotation, accessible selection summary)
  PresenceLayer (remote cursors, throttled)
  UndoManager (per user)
```

## Deep dives

- [59 scene graph and canvas editor](../chapters/part-15/59-scene-graph-and-canvas-editor/): with 100,000 shapes a linear scan checks 73354 shapes per click and a grid index checks 9.14, with the same answer in 500 of 500 queries, so pointer handling goes through a spatial index and an exact test in each shape's local space.
- [59 scene graph and canvas editor](../chapters/part-15/59-scene-graph-and-canvas-editor/): moving one shape repaints 10.22 shapes on average instead of 100,000, so the renderer tracks dirty rectangles and falls back to a full redraw only for pan and zoom.
- [38 canvas virtual grid](../chapters/part-11/38-canvas-virtual-grid/): a 100000-cell grid needs 100000 DOM nodes but only 324 canvas draws, so the board draws only what intersects the viewport and keeps the scene out of the DOM.
- [57 CRDT and OT basics](../chapters/part-15/57-crdt-and-ot-basics/): last writer wins agrees in 1000 orders but keeps every edit in 0 for sequences, so last-writer-wins is used per shape property (position, colour), where it is correct, and z-order and text inside sticky notes need sequence-aware merging.
- [28 realtime transport](../chapters/part-06/28-realtime-transport/): backoff opens 4 sockets where a naive reconnect opens 20, so the board keeps one socket and replays missed operations after reconnecting instead of reloading.

## Accessibility and security

A canvas has no accessible content of its own: keep a parallel accessible tree (a list of shapes with names, grouped by frame) that screen readers and keyboard users can navigate, with keyboard commands for select, move and resize. Respect reduced motion for zoom animations. Images and pasted content are untrusted: sanitize SVG, load images through a proxy or content-security-policy, and enforce board permissions on every operation.

## Wrap

Keep the scene as data, draw it on canvas through a spatial index and dirty rectangles, cache world transforms, merge shape properties per field and ordered content with sequence semantics, and undo per user. Watch frame time while dragging, hit-test cost, operations per second per board, reconnect replay size and accessible-tree coverage.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Draws to canvas with a scene graph, and hit tests through a spatial index and inverse transforms.
- **Senior:** Repaints dirty rectangles for small changes and explains when a full redraw is cheaper.
- **Senior:** Keeps undo per user as operations on scene data, grouping a drag into one step.
- **Staff:** Chooses the merge rule per field: last writer wins for properties, sequence semantics for z-order and text.
- **Staff:** Separates ephemeral drag positions from durable operations so sync traffic stays bounded with 40 editors.
- **Staff:** Designs the accessible parallel tree and keyboard model, not just the pointer interactions.
- **Principal:** Decides between canvas 2D, WebGL and a native-feeling renderer in WebAssembly, by board size, team skills and the cost of owning a renderer.
- **Principal:** Sets the file format and plugin surface as a long-term contract that third parties will build on.
- **Principal:** Plans how the same scene model serves export, thumbnails and server-side rendering.

## Red flags

- One DOM or SVG element per shape on boards of 100,000 shapes
- Hit testing by scanning every shape on pointer move
- Repainting the whole board for every change
- Whole-board last writer wins on concurrent edits
- Sending every intermediate drag position as a durable operation
- No accessible representation of canvas content

## Follow-ups

1. How do you hit test a freehand stroke a few pixels wide?
2. How do you keep text in sticky notes crisp at 400% zoom?
3. Two people move the same shape at the same time. What should happen?
4. How would you export a 100,000-shape board to PDF?
5. How do you make snapping fast on a large board?
6. How would plugins add new shape types safely?
