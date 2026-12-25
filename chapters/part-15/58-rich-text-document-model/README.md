# 58 · Rich Text Document Model

> Level: L5 · Part 15 · Builds on: 15, 22, 57

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/58-rich-text-document-model/).
<!-- casebook:end -->

## The problem

A rich-text editor is a document model plus a view, not a `contenteditable` div whose HTML you save. Two things go wrong when the model is loose. First, the same text gets many shapes: splitting and marking text leaves empty runs and neighbouring runs with identical marks, so two documents that look the same compare unequal, undo diffs (chapter 15) and collaboration (chapter 57) see changes that are not there, and the document keeps growing. In the demo, a model that splits runs but never normalizes breaks a schema invariant in 1000 of 1000 states and ends with 1094 runs for text the normalized model holds in 278. Second, anything that points into the document, such as a selection, a comment anchor or a remote cursor, breaks when someone else edits before it: a selection kept as raw offsets still covers the word it was on in only 15 of 1,000 seeds.

## How it works

![Diagram: steps, then normalize + map, then schema-valid doc](diagram.svg)

A document is a list of blocks (`paragraph` or `heading`), each a list of runs: text plus a sorted set of marks from the schema (`bold`, `code`, `italic`). Positions are flat offsets into the text with one position for each block boundary, so `docText` reads the document with a newline between blocks. Every change is a `Step`: insert text, delete a range, toggle a mark on a range, or split a block. `applyStep(doc, step)` returns the new document and a `StepMap` saying where content was deleted and inserted. It cuts the runs at the step's edges, edits them, and then `normalize` drops empty runs and merges neighbours with equal marks, so `checkInvariants` (no empty runs, no adjacent runs with the same marks, marks known and in schema order, at least one block) holds after every step: 0 of 1000 states break it. A delete across a block boundary joins the blocks and keeps the first block's type.

`mapPos(map, pos, assoc)` moves a position through one step: positions before the change stay, positions after it shift, positions inside a deleted range collapse to its start, and `assoc` decides which side of an insertion exactly at the position it sticks to. `mapThrough` folds that over a list of maps. A selection maps its start with `assoc = 1` and its end with `assoc = -1`, so text typed at either edge stays outside it. `runSelection` applies 100 random steps that leave the selected word alone; the mapped selection covers "editor" in 1000 of 1000 seeds after moving 19.2 positions on average. `runInvariants` drives the naive model (`applyStep(doc, step, false)`) and the normalized one with the same steps; their texts stay identical, only their shapes differ.

**Where to normalize.** The third comparison asks what normalizing costs once the document is long, and whether it can be put off. `longDoc` builds documents of 20 and 200 paragraphs, `randomSteps` makes 1,000 random edits, and `normalizeScope` replays the same edits under four policies, counting the runs normalization checks (the model's unit of cost) and the states that break an invariant. `applyStep` copies the block list but keeps every block it did not touch as the same object, so `normalizeScope` finds the changed blocks by identity. Normalizing the whole document after every step checked 319.6 runs per step on 20 paragraphs and 1007 on 200: its cost grows with the document, not with the edit. Normalizing only the blocks the step changed checked 12 and 7.1 and produced the same document, because the rest was already normal; the short document costs more here because the same 1,000 edits land on fewer paragraphs and cut each into more runs. Normalizing the whole document every 50 steps, as a pass before each save would, checked 7.8 and 21.5 runs per step but left 959 of 1,000 states invalid on 200 paragraphs, and those are the states undo history and collaborators would see.

## The code

- [`Doc`, `Step`, `StepMap`, `applyStep`](rich-text-document-model.ts)
- [`normalize`, `checkInvariants`](rich-text-document-model.ts)
- [`mapPos`, `mapThrough`](rich-text-document-model.ts)
- [`randomStep`, `runInvariants`, `runSelection`](rich-text-document-model.ts)
- [`NORMALIZE_SCOPES`, `longDoc`, `randomSteps`, `normalizeScope`](rich-text-document-model.ts)

## Run it

```bash
npx tsx chapters/part-15/58-rich-text-document-model/demo.ts
npx vitest run 58-rich-text-document-model
```

<!-- demo-output:start -->
```text
MODEL: blocks of marked text runs (bold, code, italic); random inserts, deletes, mark toggles and block splits
[1/3] 1,000 random edits, the same steps on both models (texts identical: yes)
model                               states breaking an invariant  runs at the end  empty runs at the end
----------------------------------  ----------------------------  ---------------  ---------------------
naive: split runs, never normalize  1000 of 1000                  1094             752
normalized after every step         0 of 1000                     278              0
[2/3] A selection on "editor", then 100 random steps that leave those six letters alone, 1,000 seeds
selection kept as                    still covers "editor"
-----------------------------------  ---------------------
raw offsets                          15 of 1000
positions mapped through every step  1000 of 1000
  The mapped selection moved 19.2 positions on average.
[3/3] Where to normalize: 1,000 random edits on documents of 20 and 200 paragraphs
normalize                                     runs checked per step, 20 paragraphs  runs checked per step, 200 paragraphs  invalid states, 200 paragraphs
--------------------------------------------  ------------------------------------  -------------------------------------  ------------------------------
never (the naive model)                       0                                     0                                      1000 of 1000
whole document after every step               319.6                                 1007                                   0 of 1000
only the blocks the step changed              12                                    7.1                                    0 of 1000
whole document every 50 steps, before a save  7.8                                   21.5                                   959 of 1000

RESULT: naive model: 1000 of 1000 states break an invariant, 1094 runs for text the normalized model holds in 278.
        normalized model: 0 of 1000; a mapped selection covers the same text in 1000 of 1000 seeds, raw offsets in 15.
        normalizing only the changed blocks checks 7.1 runs per step on 200 paragraphs, the whole document 1007; normalizing every 50 steps leaves 959 of 1000 states invalid.
```
<!-- demo-output:end -->

## Trade-offs

A schema with normalization makes every document have one canonical shape, which is what lets equality checks, undo, collaboration and serialization stay simple; the cost is that every step pays for a normalization pass and that content the schema does not know must be dropped or converted on the way in (the second challenge). Flat integer positions, as in ProseMirror, are cheap to store and map but must be mapped through every step that happens after they were taken; path-based positions (child indexes plus an offset, as in Slate) read more naturally but need the same mapping, and break in the same way when they are not mapped (Lexical points use a node key plus an offset instead). Keeping steps as data rather than mutating the document in place is what makes the maps, undo history and collaboration possible, at the price of allocating a new document per step. Normalizing inside the step, as here, keeps the invariants local; normalizing lazily before save lets invalid states leak into undo history and remote peers.

The third comparison puts numbers on that. Normalize after every step, but only what the step changed: 7.1 runs per step on 200 paragraphs against 1007 for the whole document, with no invalid state. A pass before save is not even reliably cheaper (21.5 runs per step against 7.1 on 200 paragraphs, 7.8 against 12 on 20) and leaves 959 of 1,000 states broken. Slate works the scoped way: each operation records the paths it dirtied, `Editor.normalize` normalizes only those, and its `force` option marks every node dirty for a full pass; `Editor.withoutNormalizing` defers normalization only until one batch of transforms finishes.

**Model limits:** two block types, three marks with no attributes (no link URLs), no nesting such as lists or tables, and no replace step that deletes and inserts at once. Positions are string indexes, which count UTF-16 code units rather than grapheme clusters (the demo's ASCII text never tells them apart), and there is no view: browsers' `beforeinput` events and DOM selection syncing are out of scope. The 1000-of-1000 naive failure rate is high because a single edit can break an invariant: the demo's first step cuts a run into neighbours with equal marks, and its fifth leaves an empty run; the point is how quickly an unnormalized model drifts, not the exact number. The normalization-scope comparison counts runs checked as its only cost, ignores the block-list copy every step makes, and assumes the changed blocks are known exactly; the save interval of 50 steps is an assumption, and its edits fall uniformly across the document, while a real writer's edits cluster near the cursor.

## How it's done in production

- [ProseMirror guide](https://prosemirror.net/docs/guide/): schemas, steps, transforms and position mapping, the model this chapter copies
- [ProseMirror reference](https://prosemirror.net/docs/ref/): `StepMap`, `Mapping`, `mapResult` and `assoc` in detail
- Marijn Haverbeke, [Collaborative editing in ProseMirror](https://marijnhaverbeke.nl/blog/collaborative-editing.html): why steps and maps make collaboration work
- [Slate: normalizing](https://docs.slatejs.org/concepts/11-normalizing): schema constraints enforced after every change
- [Slate: `Editor.normalize` and `Editor.withoutNormalizing`](https://docs.slatejs.org/api/nodes/editor), with the source of [`apply`](https://github.com/ianstormtaylor/slate/blob/main/packages/slate/src/core/apply.ts) and [`normalize`](https://github.com/ianstormtaylor/slate/blob/main/packages/slate/src/editor/normalize.ts): each operation adds the paths it dirtied, only those are normalized, and `force` marks every node dirty
- [Lexical: editor state](https://lexical.dev/docs/concepts/editor-state): an immutable document model separate from the DOM
- [W3C Input Events Level 2](https://www.w3.org/TR/input-events-2/) and [MDN: beforeinput](https://developer.mozilla.org/en-US/docs/Web/API/Element/beforeinput_event): how a view turns keystrokes into steps
- [MDN: the paste event](https://developer.mozilla.org/en-US/docs/Web/API/Element/paste_event) and [MDN: HTML Sanitizer API](https://developer.mozilla.org/en-US/docs/Web/API/HTML_Sanitizer_API): reading pasted HTML and making it safe before coercion

## Interview angle

1. Why not store the editor's `innerHTML` as the document? *Hint:* The same visible text has many HTML shapes, so equality, undo diffs and collaboration see changes that are not there; a schema with normalization gives one shape, and the demo's unnormalized model breaks an invariant in 1000 of 1000 states. *Follow-up:* What does the view layer still need the DOM for?
2. Which invariants would you enforce on a document of blocks and marked text, and on how much of it? *Hint:* No empty runs, no adjacent runs with identical marks, marks in schema order, at least one block; re-checking only the blocks a step changed checked 7.1 runs per step on 200 paragraphs, the whole document 1007. *Follow-up:* How does the editor know which blocks a step changed?
3. How does a comment anchor survive edits made before it? *Hint:* Every step returns a map, and the anchor is mapped through each one; raw offsets kept the demo's selection on its word in 15 of 1,000 seeds, mapped positions in 1,000. *Follow-up:* What should happen when the anchored text is deleted?
4. Text is typed exactly at the start of a selection. Should the selection grow? *Hint:* No: map the start with `assoc = 1` and the end with `assoc = -1` so text at either edge stays outside. *Follow-up:* When would you want the opposite, such as for a bold mark?
5. How do you handle pasted HTML from another site? *Hint:* Sanitize it (chapter 22), then coerce it to the schema: known blocks become blocks, known inline tags become marks, scripts and styles are dropped, unknown wrappers are unwrapped. *Follow-up:* What should paste do with a table if the schema has none?
6. Why model edits as steps rather than mutating the document? *Hint:* Steps are data with maps, so they can be inverted for undo (chapter 15), sent to collaborators (chapter 57), and used to map positions. *Follow-up:* What does inverting a delete step need to remember?
7. Why not normalize once, just before save? *Hint:* A whole-document pass every 50 steps checked 21.5 runs per step on 200 paragraphs, three times the scoped 7.1, and left 959 of 1,000 states between saves invalid for undo history and collaborators to see. *Follow-up:* When is deferring safe, as inside Slate's `withoutNormalizing`?
8. How would you add a link mark with a URL? *Hint:* Marks gain attributes, and equality between neighbouring runs compares attributes too, so two links to different URLs never merge. *Follow-up:* Should typing at the end of a link extend it?

## Red flags

- Saving `innerHTML` as the source of truth
- Normalizing only before save, so undo history holds invalid shapes
- Storing comment anchors or cursors as raw offsets without mapping them
- Pasting HTML straight into the document without sanitizing and coercing it
- Comparing documents by structure when the model allows several shapes for the same content
- Selections that grow when someone types at their edge

## Challenges

1. **`mapResult` and `invertMap`**: map a position through a list of maps and also report whether the content it pointed at was deleted (the side chosen by `assoc` decides at the edges), and invert a map so positions that were not deleted map back to where they started.
2. **`coercePaste`**: turn a pasted tree of tags and text into schema-valid blocks: `p`, `div` and `li` become paragraphs, `h1` to `h6` headings, `b`/`strong`, `i`/`em` and `code` become marks, `script` and `style` are dropped with their content, other tags are unwrapped, text outside a block gets its own paragraph, and blocks with no text are dropped.

```bash
npx vitest run --config vitest.challenges.config.ts 58-rich-text-document-model
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-15/58-rich-text-document-model).

## Go further

- [Chapter 15](../../part-03/15-undo-redo/) (undo and redo): inverted steps as the undo history
- [Chapter 22](../../part-05/22-xss-safe-html/) (XSS-safe HTML): sanitizing pasted HTML before it is coerced
- [Chapter 57](../57-crdt-and-ot-basics/) (CRDT and OT basics): the sequence underneath a collaborative document
- [Chapter 59](../59-scene-graph-and-canvas-editor/) (scene graph and canvas editor): a document model for shapes instead of text
- [ProseMirror guide: document transformations](https://prosemirror.net/docs/guide/#transform): the full step and mapping design
