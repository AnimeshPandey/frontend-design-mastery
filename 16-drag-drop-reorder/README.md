# 16 · Drag & Drop Reorder

> Pointer and keyboard reorder that always yields a permutation of ids.

## The problem

Reorderable lists often ship mouse-only HTML5 DnD, drop focus on release, and occasionally **lose or duplicate** ids under racey index math. The invariant: every reorder is a **permutation** of the same id set. Keyboard parity is required for a11y.

## How it works

![Diagram](../assets/16-drag-drop-reorder.svg)

- `beginDrag` → `hoverAt` → `drop` or `cancel`.
- `cancel` restores the pre-drag order.
- `moveWithKeyboard` applies the same permutation class.
- `isPermutation` checks no loss/dup.

## The code

- [`createReorderController`](drag-drop-reorder.ts)
- [`isPermutation`](drag-drop-reorder.ts)

## Run it

```bash
npx tsx 16-drag-drop-reorder/demo.ts
npx vitest run 16-drag-drop-reorder
```

<!-- demo-output:start -->
```text
SIMULATION: reorderable list of 8 ids (pointer + keyboard)
[1/3] Drag item at index 3 to index 7
stage                     order     permutation?
------------------------  --------  ------------
initial                   abcdefgh  yes         
after drag 3→7            abcefghd  true        
after cancel              abcefghd  true        
after keyboard move a→+1  bacefghd  true        
[2/3] What changed
  Pointer drop rewrote order; cancel restored the pre-drag sequence.
  Keyboard move produced the same class of permutation (no loss/dup).
[3/3] What the numbers mean
  Reorder must be a permutation of ids — never invent or drop an id.

RESULT: drag 3→7: abcdefgh → abcefghd; cancel noop; keyboard still a permutation.
        Drag/keyboard reorder preserves the id set; drop outside cancels.
```
<!-- demo-output:end -->

## Trade-offs

| | Pointer DnD | Buttons / keyboard |
|---|---|---|
| Discoverability | Direct | Explicit move controls |
| Touch | Conflicts with scroll | Safer |
| A11y | Needs SR announcements | Easier baseline |

## How it's done in production

- Prefer pointer events over HTML5 DnD for lists
- APG sortable list patterns
- Announce reorder to screen readers

## Interview angle

1. Design reorderable list. *Follow-up:* Touch.
2. Why HTML5 DnD is often avoided.
3. Keyboard alternative for a11y.
4. Auto-scroll near edges.
5. Multi-select drag.
6. Droppable zones + cancel.
7. Virtualization + drag preview.
8. Announce reorder to SR users.

## Red flags

- Mouse-only reorder
- Losing focus after drop
- Ids lost or duplicated
- Ignoring touch scroll conflicts

## Challenges

1. **`createMultiReorder`** — move a selection block.
2. **`createAutoScrollReorder`** — edge auto-scroll model.

## Go further

- Pointer Events MDN
- Chapter 14 focus after drop
