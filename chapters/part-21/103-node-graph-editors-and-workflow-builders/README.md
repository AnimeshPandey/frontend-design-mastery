# 103 · Node Graph Editors and Workflow Builders

> Level: L5 · Part 21 · Builds on: 16, 59, 88

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/103-node-graph-editors-and-workflow-builders/).
<!-- casebook:end -->

## The problem

An automation product lets customers build workflows on a canvas: a trigger, then steps that fetch, transform, branch and send, joined by edges from output ports to input ports. Most workflows have a few dozen nodes, but the largest customers have 2,000 nodes and 2,547 edges.

The first editor kept the whole graph in one piece of state and rendered every node and edge whenever it changed. Dragging a node on the big workflow cost 118.2 ms a frame. It accepted any connection, so 1,567 of 10,000 connections were mistakes (wrong data types, or loops) that showed up only when the workflow ran. And it re-ran auto-layout after every change, so the node a person had just found jumped somewhere else.

## How it works

![Diagram: canvas, then typed ports, then validator](diagram.svg)

**Render less while dragging.** `frame` prices one drag frame under four renderers, at 40 µs per node, 15 µs per edge and 1 µs to skip a memoized component:

- **Memoizing nodes and edges** means a drag re-renders only the dragged node and its edges, and checks the rest: 4.63 ms. React Flow's performance guide names unnecessary re-renders as a main cause of slow editors, and warns against node components that read the whole nodes array.
- **Mounting only visible elements**, which React Flow offers as `onlyRenderVisibleElements`, keeps 126 elements on screen at 100% zoom on average, instead of 4,547: 0.21 ms a drag frame.
- **Simple shapes when zoomed out.** Culling does nothing when the whole graph fits on screen: zooming out to fit still mounted everything in 118.2 ms. Drawing nodes as plain boxes below 50% zoom, without ports or labels, brought that to 15.6 ms.

**Check connections when they are made.** `caughtWhenConnecting` compares four checks on 10,000 connections, 30% of them to ports typed `any`:

- **Declared port types** caught 879 of 1,567 mistakes. Loops are not type errors, and an `any` port accepts everything.
- **Adding a cycle check** caught 1,194. `cycleCheck` searches downstream of the target for the source. Searching everything visited 162 nodes on average; stopping at the source's column, since nothing beyond it can lead back, visited 7.
- **Typing `any` ports from sample data** caught 1,493, leaving 74 to fail at run time. n8n lets builders pin data from an earlier run so later steps can be designed without calling the external system again; the same sample tells the editor what an `any` port really carries.

**Lay out without moving people's work.** `editing` follows 50 people who each add 80 nodes. `layered` is a small layered layout: columns by longest path, rows ordered by the median of each node's parents, one sweep up and down, each column centred.

- **Auto-layout after every change** kept the drawing 771 px tall with 56.2 edge crossings, but moved other nodes in 62.0 of 80 edits.
- **Placing new nodes only**, right of a parent in the first free row, moved nothing. It ended 1,868 px tall with 62.3 crossings.
- **A tidy up button** gave the auto-layout result once, when asked. It moved 79.0 nodes at that moment, which people expect because they pressed it.

## The code

- [`workflow`, `visibleNodes`, `FIT`](node-graph-editors-and-workflow-builders.ts): a 2,000-node workflow and what is on screen
- [`RENDERERS`, `frame`](node-graph-editors-and-workflow-builders.ts): the cost of a first render and a drag frame
- [`mistakes`, `CHECKS`, `caughtWhenConnecting`, `cycleCheck`](node-graph-editors-and-workflow-builders.ts): connection mistakes and what catches them
- [`grow`, `layered`, `placeNew`, `edgeCrossings`, `editing`](node-graph-editors-and-workflow-builders.ts): three ways to lay out a growing workflow

## Run it

```bash
npx tsx chapters/part-21/103-node-graph-editors-and-workflow-builders/demo.ts
npx vitest run 103-node-graph-editors-and-workflow-builders
```

<!-- demo-output:start -->
```text
MODEL: a workflow of 2,000 nodes and 2,547 edges in 40 columns, on a 1440x900 screen
[1/3] Rendering: 50 views at 100% zoom and the whole graph zoomed to fit, dragging a visible node
renderer                                 elements mounted at 100%  first render at 100%  drag frame at 100%  zooming out to fit  drag frame when fitted
---------------------------------------  ------------------------  --------------------  ------------------  ------------------  ----------------------
re-render every node and edge            4547                      118.2 ms              118.20 ms           118.2 ms            118.2 ms
memoized nodes and edges                 4547                      118.2 ms              4.63 ms             118.2 ms            4.6 ms
memoized, only visible elements mounted  126                       3.0 ms                0.21 ms             118.2 ms            4.6 ms
the same, simple shapes when zoomed out  126                       3.0 ms                0.21 ms             15.6 ms             4.6 ms
[2/3] Validating connections: 10,000 connections, 30% of ports typed any, sample data upstream for 80%
check                                        mistakes caught when connecting  mistakes that reached a run
-------------------------------------------  -------------------------------  ---------------------------
no checks until it runs                      0                                1567
declared port types when connecting          879                              688
port types and cycles when connecting        1194                             373
the same, typing any ports from sample data  1493                             74
cycle check before connecting               nodes visited, average  connections refused as cycles
------------------------------------------  ----------------------  -----------------------------
search everything downstream of the target  162                     8
stop at the source's column                 7                       8
[3/3] Layout while building: 50 people each add 80 nodes, one at a time
layout                               edits that moved other nodes  other nodes moved per edit  edge crossings at the end  height at the end  nodes moved by the final tidy-up
-----------------------------------  ----------------------------  --------------------------  -------------------------  -----------------  --------------------------------
auto-layout after every change       62.0 of 80                    2.7                         56.2                       771 px             0.0
place new nodes, keep the rest       0.0 of 80                     0.0                         62.3                       1868 px            0.0
place new nodes, tidy up on request  0.0 of 80                     0.0                         56.2                       771 px             79.0

RESULT: re-rendering every node and edge cost 118.2 ms per drag frame; memoized nodes 4.63 ms; mounting only visible elements 0.21 ms, but zooming out to fit still took 118.2 ms, or 15.6 ms with simple shapes
        type checks when connecting caught 879 of 1567 mistakes; adding cycle checks 1194, and typing any ports from sample data 1493; a cycle check visited 162 nodes, or 7 when it stopped at the source's column
        auto-layout after every change moved other nodes in 62.0 of 80 edits; placing only new nodes moved none but ended 1868 px tall with 62.3 crossings, against 771 px and 56.2; a tidy-up on request moved 79.0 nodes once
```
<!-- demo-output:end -->
## Trade-offs

Memoization only works if the data is shaped for it: each node needs its own stable props, so moving one node must not create a new array that every component reads. Culling moves the cost to panning, since nodes mount as they enter the view. Strict port types make the editor safer and the product harder to use: some steps really do accept anything, and an error on every half-finished connection annoys builders. So some editors allow the connection and mark it as invalid; Blender's geometry nodes draw it as a red line. The column shortcut in the cycle check needs a column number for every node kept up to date as edges change. A layout that never moves nodes drifts into a tall, tangled drawing; one that always moves them destroys people's sense of where things are.

**Model limits:** fixed costs per node, per edge and per memo check; a workflow whose edges only join neighbouring columns; mistakes drawn at fixed rates; layout scored by crossings and height only, ignoring edge length and edges drawn through nodes; a median heuristic with one sweep, where production engines run several passes and swap neighbours.

## How it's done in production

- [React Flow: performance](https://reactflow.dev/learn/advanced-use/performance): memoizing custom nodes, and not reading the nodes array inside them
- [React Flow: the ReactFlow component](https://reactflow.dev/api-reference/react-flow): `onlyRenderVisibleElements`, which renders only the nodes and edges in the viewport
- [React Flow: layouting](https://reactflow.dev/learn/layouting/layouting): dagre, d3-hierarchy, d3-force and elkjs compared
- [Eclipse Layout Kernel: ELK Layered](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html): nodes in layers, reordered to minimise edge crossings
- [Graphviz: a technique for drawing directed graphs](https://graphviz.org/documentation/TSE93.pdf): the paper behind dot: ranking, ordering within ranks, coordinates, then splines for the edges
- [n8n: pin and mock data](https://docs.n8n.io/build/work-with-data/pin-and-mock-data): building later steps against data from an earlier run

## Interview angle

1. Dragging a node in a 2,000-node graph is slow. What do you check first? *Hint:* Whether one moved node re-renders all 2,000; memoized nodes cut a frame from 118.2 ms to 4.63 ms. *Follow-up:* How do you keep node props stable while positions change?
2. When does mounting only visible elements stop helping? *Hint:* When the whole graph fits on screen; zooming out still mounted everything in 118.2 ms. *Follow-up:* What would you draw for a node at 12% zoom?
3. Where should port types be checked? *Hint:* When connecting, plus a whole-graph check before a run; declared types alone caught 879 of 1,567 mistakes. *Follow-up:* What do you do about ports typed any?
4. How do you stop a user creating a loop? *Hint:* Before adding an edge from A to B, search downstream of B for A. *Follow-up:* How does a column number per node shorten the search?
5. Should the editor block an invalid connection or allow it and flag it? *Hint:* Blocking is safer; flagging keeps half-finished work. *Follow-up:* Which errors must block a run?
6. Auto-layout after every change or only on request? *Hint:* Laying out after every change moved other nodes in 62 of 80 edits; a tidy up button moves them once, when asked. *Follow-up:* How would you lay out only the new part?
7. How do layered layouts reduce edge crossings? *Hint:* Assign columns, then reorder each column by the median or barycenter of its neighbours, sweeping both ways. *Follow-up:* Why is the exact minimum impractical?
8. An agent edits the workflow while a person is looking at it. What changes? *Hint:* Its edits arrive as a stream of operations (chapter 88) that must be validated like a person's. *Follow-up:* How do you show which nodes the agent changed?

## Red flags

- One state object for the whole graph that every node reads
- Rendering 2,000 full nodes when zoomed out to fit
- Port types that are all `any`
- Loops found only when the workflow runs
- Auto-layout after every keystroke
- A layout that never tidies, so big workflows sprawl

## Challenges

1. **`validateGraph`**: check a workflow against its node types' ports. Report edges to an unknown node or port; type mismatches, where neither side is `any`; inputs with more than one edge unless declared `many`; required inputs with no edge; and every group of nodes that can reach each other, self-loops included. Edges with an unknown port are ignored for the other checks. Return unknown ports, mismatches, too-many, missing inputs, then cycles, each in input order.
2. **`crossings`**: count crossings between neighbouring layers, then reduce them with the barycenter heuristic. Sweep down, ordering each layer by the average position of its neighbours in the layer above, then up, using the layer below. A node with no neighbours keeps its current position, and ties keep the current order. Keep the best ordering after each sweep; stop after a round with no improvement, or after 4 rounds. Never mutate the input.

```bash
npx vitest run --config vitest.challenges.config.ts 103-node-graph-editors-and-workflow-builders
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/103-node-graph-editors-and-workflow-builders).

## Go further

- [Chapter 16](../../part-03/16-drag-drop-reorder/) (drag, drop and reorder): pointer handling behind dragging nodes and edges
- [Chapter 59](../../part-15/59-scene-graph-and-canvas-editor/) (scene graph and canvas editor): drawing large scenes on a canvas, and hit testing
- [Chapter 88](../../part-20/88-ag-ui-event-protocol/) (AG-UI event protocol): streaming an agent's edits to the editor
- [Chapter 98](../98-metadata-driven-applications/) (metadata-driven applications): the same dependency graphs, for form rules
