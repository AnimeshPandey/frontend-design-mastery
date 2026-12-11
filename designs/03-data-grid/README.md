# Design 03 · Data grid

> Composes chapters (11 virtualization, 15 undo/redo, 04 layout batching, 14 focus model) into one interview-shaped product surface.

## The problem

You need a small runnable system that cites chapter demos by number. It is plain TypeScript, with no framework.

## How it is composed

11 virtualization, 15 undo/redo, 04 layout batching, 14 focus model.

Pairs with [interview 05](../../interviews/05-data-grid.md).

## Run it

```bash
npx tsx designs/03-data-grid/demo.ts
npx vitest run designs/03-data-grid
```

<!-- demo-output:start -->
```text
SIMULATION: Design 03 data grid (11+15+04+14)
[A] mid scroll start=174 end=202 nodes=28
[B] edit → hello
    undo → ""
    redo → hello
[C] layout interleaved=200 batched=1
[D] focusIndex=2

RESULT: mid nodes=28; undo restores empty; batched layouts=1 vs interleaved=200; focus=2.
```
<!-- demo-output:end -->

## Trade-offs

Headless deterministic models beat pixel UI for interview prep. Interactive HTML is optional sugar and is not required to prove the RESULT.

## Challenges

None on `main`. Implement product variants in your own branch after the paired mock.
