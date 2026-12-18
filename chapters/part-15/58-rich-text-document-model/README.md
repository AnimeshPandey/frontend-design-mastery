# 58 · Rich Text Document Model

> Level: L5 · Part 15 · Builds on: 15, 22, 57

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/58-rich-text-document-model/).
<!-- casebook:end -->

## The problem

A rich-text editor is a document model plus a view, not a `contenteditable` div whose HTML you save. Two things go wrong when the model is loose. First, the same text gets many shapes: splitting and marking text leaves empty runs and neighbouring runs with identical marks, so two documents that look the same compare unequal, undo diffs (chapter 15) and collaboration (chapter 57) see changes that are not there, and the document keeps growing. In the demo, a model that splits runs but never normalizes breaks a schema invariant in 1000 of 1000 states and ends with 1094 runs for text the normalized model holds in 278. Second, anything that points into the document, such as a selection, a comment anchor or a remote cursor, breaks when someone else edits before it: a selection kept as raw offsets still covers the word it was on in only 15 of 1,000 seeds.

## How it works

![Diagram](diagram.svg)

A document is a list of blocks (`paragraph` or `heading`), each a list of runs: text plus a sorted set of marks from the schema (`bold`, `code`, `italic`). Positions are flat offsets into the text with one position for each block boundary, so `docText` reads the document with a newline between blocks. Every change is a `Step`: insert text, delete a range, toggle a mark on a range, or split a block. `applyStep(doc, step)` returns the new document and a `StepMap` saying where content was deleted and inserted. It cuts the runs at the step's edges, edits them, and then `normalize` drops empty runs and merges neighbours with equal marks, so `checkInvariants` (no empty runs, no adjacent runs with the same marks, marks known and in schema order, at least one block) holds after every step: 0 of 1000 states break it. A delete across a block boundary joins the blocks and keeps the first block's type.

`mapPos(map, pos, assoc)` moves a position through one step: positions before the change stay, positions after it shift, positions inside a deleted range collapse to its start, and `assoc` decides which side of an insertion exactly at the position it sticks to. `mapThrough` folds that over a list of maps. A selection maps its start with `assoc = 1` and its end with `assoc = -1`, so text typed at either edge stays outside it. `runSelection` applies 100 random steps that leave the selected word alone; the mapped selection covers "editor" in 1000 of 1000 seeds after moving 19.2 positions on average. `runInvariants` drives the naive model (`applyStep(doc, step, false)`) and the normalized one with the same steps; their texts stay identical, only their shapes differ.

## The code

- [`Doc`, `Step`, `StepMap`, `applyStep`](rich-text-document-model.ts)
- [`normalize`, `checkInvariants`](rich-text-document-model.ts)
- [`mapPos`, `mapThrough`](rich-text-document-model.ts)
- [`randomStep`, `runInvariants`, `runSelection`](rich-text-document-model.ts)

## Run it

```bash
npx tsx chapters/part-15/58-rich-text-document-model/demo.ts
npx vitest run 58-rich-text-document-model
```

<!-- demo-output:start -->
```text
MODEL: blocks of marked text runs (bold, code, italic); random inserts, deletes, mark toggles and block splits
[1/2] 1,000 random edits, the same steps on both models (texts identical: yes)
model                               states breaking an invariant  runs at the end  empty runs at the end
----------------------------------  ----------------------------  ---------------  ---------------------
naive: split runs, never normalize  1000 of 1000                  1094             752                  
normalized after every step         0 of 1000                     278              0                    
[2/2] A selection on "editor", then 100 random steps that leave those six letters alone, 1,000 seeds
selection kept as                    still covers "editor"
-----------------------------------  ---------------------
raw offsets                          15 of 1000           
positions mapped through every step  1000 of 1000         
  The mapped selection moved 19.2 positions on average.

RESULT: naive model: 1000 of 1000 states break an invariant, 1094 runs for text the normalized model holds in 278.
        normalized model: 0 of 1000; a mapped selection covers the same text in 1000 of 1000 seeds, raw offsets in 15.
```
<!-- demo-output:end -->

## Trade-offs

A schema with normalization makes every document have one canonical shape, which is what lets equality checks, undo, collaboration and serialization stay simple; the cost is that every step pays for a normalization pass and that content the schema does not know must be dropped or converted on the way in (the second challenge). Flat integer positions, as in ProseMirror, are cheap to store and map but must be mapped through every step that happens after they were taken; path-based positions (block index plus offset, as in Slate and Lexical) read more naturally but need the same mapping, and break in the same way when they are not mapped. Keeping steps as data rather than mutating the document in place is what makes the maps, undo history and collaboration possible, at the price of allocating a new document per step. Normalizing inside the step, as here, keeps the invariants local; normalizing lazily before save lets invalid states leak into undo history and remote peers.

**Model limits:** two block types, three marks with no attributes (no link URLs), no nesting such as lists or tables, and no replace step that deletes and inserts at once. Positions count characters, not UTF-16 code units versus grapheme clusters, and there is no view: browsers' `beforeinput` events and DOM selection syncing are out of scope. The 1000-of-1000 naive failure rate is high because the very first edit at a run edge leaves an empty run; the point is how quickly an unnormalized model drifts, not the exact number.

## How it's done in production

- [ProseMirror guide](https://prosemirror.net/docs/guide/): schemas, steps, transforms and position mapping, the model this chapter copies
- [ProseMirror reference](https://prosemirror.net/docs/ref/): `StepMap`, `Mapping`, `mapResult` and `assoc` in detail
- Marijn Haverbeke, [Collaborative editing in ProseMirror](https://marijnhaverbeke.nl/blog/collaborative-editing.html): why steps and maps make collaboration work
- [Slate: normalizing](https://docs.slatejs.org/concepts/11-normalizing): schema constraints enforced after every change
- [Lexical: editor state](https://lexical.dev/docs/concepts/editor-state): an immutable document model separate from the DOM
- [W3C Input Events Level 2](https://www.w3.org/TR/input-events-2/) and [MDN: beforeinput](https://developer.mozilla.org/en-US/docs/Web/API/Element/beforeinput_event): how a view turns keystrokes into steps
- [MDN: the paste event](https://developer.mozilla.org/en-US/docs/Web/API/Element/paste_event) and [MDN: HTML Sanitizer API](https://developer.mozilla.org/en-US/docs/Web/API/HTML_Sanitizer_API): reading pasted HTML and making it safe before coercion

## Interview angle

1. Why not store the editor's `innerHTML` as the document? *Hint:* The same visible text has many HTML shapes, so equality, undo diffs and collaboration see changes that are not there; a schema with normalization gives one shape, and the demo's unnormalized model breaks an invariant in 1000 of 1000 states. *Follow-up:* What does the view layer still need the DOM for?
2. Which invariants would you enforce on a document of blocks and marked text? *Hint:* No empty text runs, no adjacent runs with identical marks, marks from the schema in a fixed order, and at least one block. *Follow-up:* Where do you enforce them: per step or before save?
3. How does a comment anchor survive edits made before it? *Hint:* Every step returns a map, and the anchor is mapped through each one; raw offsets kept the demo's selection on its word in 15 of 1,000 seeds, mapped positions in 1,000. *Follow-up:* What should happen when the anchored text is deleted?
4. Text is typed exactly at the start of a selection. Should the selection grow? *Hint:* No: map the start with `assoc = 1` and the end with `assoc = -1` so text at either edge stays outside. *Follow-up:* When would you want the opposite, such as for a link mark?
5. How do you handle pasted HTML from another site? *Hint:* Sanitize it (chapter 22), then coerce it to the schema: known blocks become blocks, known inline tags become marks, scripts and styles are dropped, unknown wrappers are unwrapped. *Follow-up:* What should paste do with a table if the schema has none?
6. Why model edits as steps rather than mutating the document? *Hint:* Steps are data with maps, so they can be inverted for undo (chapter 15), sent to collaborators (chapter 57), and used to map positions. *Follow-up:* What does inverting a delete step need to remember?
7. Flat integer positions or paths of indexes? *Hint:* Flat positions are compact and map with simple arithmetic; paths read naturally but need the same mapping, and both break unmapped. *Follow-up:* Which is easier to store in a database next to a comment?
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
- [ProseMirror guide: document transformations](https://prosemirror.net/docs/guide/): the full step and mapping design
