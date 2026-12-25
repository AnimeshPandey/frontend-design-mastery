# 16 · Drag & Drop Reorder

> Level: L3 · Part 3 · Builds on: 14

> Pointer and keyboard reorder that always yields a permutation of ids.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/16-drag-drop-reorder/).
<!-- casebook:end -->

## The problem

Reorderable lists can ship mouse-only HTML5 DnD, drop focus on release, and occasionally **lose or duplicate** ids under racey index math. The invariant: every reorder is a **permutation** of the same id set. Keyboard parity is required for a11y.

## How it works

![Diagram: drag, then drop, then order](diagram.svg)

- `beginDrag` → `hoverAt` → `drop` or `cancel`.
- `cancel` restores the pre-drag order.
- `moveWithKeyboard` applies the same permutation class.
- `isPermutation` checks no loss/dup.

The controller never touches the DOM: pointer and keyboard handlers both reduce to the same moves on an array of ids, which is what makes the permutation check easy. Hover only previews the target position, and the order commits on drop.

The HTML drag and drop API has no keyboard path and behaves differently with touch, so some list libraries build on Pointer Events instead, with `setPointerCapture` and `touch-action: none` on the handle. Keyboard users need a mode of their own: Space or Enter picks an item up, the arrow keys move it, Space or Enter drops it and Escape cancels, with each step announced in a live region ("Moved Invoice 4 to position 2 of 7"). dnd-kit, for example, ships pointer and keyboard sensors and screen reader announcements.

The third comparison follows the order to the server. `orderingCost` saves 1,000 nearby moves in a list of 500 rows four ways, then 1,000 drops into the same slot. Saving the whole order wrote 500 rows per move, and when two people saved at once from the same starting order, the later save always erased the earlier move. Renumbering integer positions wrote 10873 rows, every row between the old and the new place, and 21 of 500 concurrent pairs scrambled because their ranges overlapped. A fractional index gives the moved row a key between its new neighbours, so each move wrote 1 row and both concurrent moves survived. Dropping 1,000 times into the same slot shows its limit: a float ran out of precision every 53 drops and renumbered the list 18 times, 9982 rows in all, while a digit-string key never runs out but grew to 336 digits.

## The code

- [`createReorderController`](drag-drop-reorder.ts)
- [`isPermutation`](drag-drop-reorder.ts)

## Run it

```bash
npx tsx chapters/part-03/16-drag-drop-reorder/demo.ts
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
[3/3] Saving the order of 500 rows: 1,000 nearby moves, then 1,000 drops into the same slot
how the order is saved                                      rows written, nearby moves  concurrent pairs with a lost move (of 500)  rows written, same slot  longest key
----------------------------------------------------------  --------------------------  ------------------------------------------  -----------------------  ------------
save the whole order                                        500000                      500                                         500000                   none
renumber integer positions                                  10873                       21                                          499000                   3 digits
fractional index as a float, renumber all when it runs out  1000                        0                                           9982                     8-byte float
fractional index as a digit string                          1000                        0                                           1000                     336 digits

RESULT: drag 3→7: abcdefgh → abcefghd; cancel noop; keyboard still a permutation.
        Drag/keyboard reorder preserves the id set; drop outside cancels.
        saving 1,000 moves of 500 rows: the whole order 500000 rows and 500 of 500 concurrent pairs lost a move; renumbering 10873 rows and 21 pairs scrambled; a fractional index 1000 rows and none lost; 1,000 drops into one slot cost the float 9982 rows and grew string keys to 336 digits.
```
<!-- demo-output:end -->

## Trade-offs

| | Pointer DnD | Buttons / keyboard |
|---|---|---|
| Discoverability | Direct | Explicit move controls |
| Touch | Conflicts with scroll | Safer |
| A11y | Needs SR announcements | Easier baseline |

Pointer-driven reorder feels direct but fights touch scrolling and needs announcements for screen reader users. Explicit move controls and keyboard shortcuts are more discoverable for assistive tech and should ship alongside dragging, not instead of it.

Fractional indexing is a common choice for shared, frequently reordered lists: one row per move and no lost moves. Keep keys short with an occasional background rebalance, and break ties between equal keys by id, since two people can drop into the same gap at once.

**Model limits:** reordering ids in one flat list; it omits nested and cross-list drops, auto-scroll near edges, touch gestures and announcing the result to screen readers. The persistence comparison treats consecutive moves as simultaneous saves and counts rows written, not bytes or round trips.

## How it's done in production

- MDN [Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events): one model for mouse, touch and pen
- MDN [HTML Drag and Drop API](https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API): what the native API covers, from dragging within a page to dragging data out and dropping files in
- MDN [`setPointerCapture`](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture): keep receiving moves when the pointer leaves the item
- MDN [`touch-action`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action): stop the browser scrolling instead of dragging

## Interview angle

1. How would you design a reorderable list? *Hint:* Keep order as an array of ids and drive pointer and keyboard through one move function, with cancel restoring the original: abcdefgh became abcefghd and every result stayed a permutation. *Follow-up:* What changes on touch devices?
2. How would you save the new order to the server? *Hint:* Saving the whole order wrote 500 rows per move, renumbering 10873 rows for 1,000 moves, and a fractional index 1 row per move. *Follow-up:* What does each cost on a list of 100,000 rows?
3. What happens when two people reorder the same list at once? *Hint:* Saving the whole order lost a move in every concurrent pair, renumbering scrambled 21 of 500, and fractional keys kept both moves. *Follow-up:* How do you break a tie when both land in the same gap?
4. What is the weakness of fractional indexing? *Hint:* 1,000 drops into one slot made a float renumber the list 18 times (9982 rows) and grew a string key to 336 digits. *Follow-up:* When and where would you rebalance?
5. Why do many teams avoid the HTML drag and drop API? *Hint:* It has no keyboard path, weak touch support and little control over the drag image, so libraries such as dnd-kit build on Pointer Events with `setPointerCapture`. *Follow-up:* When is it still the right tool, such as dropping files?
6. What keyboard alternative does accessibility require? *Hint:* Space or Enter picks an item up, arrows move it, Space or Enter drops it and Escape cancels, each step announced in a live region. *Follow-up:* Would you announce intermediate positions?
7. How do you auto-scroll when dragging near the edges? *Hint:* Derive the scroll speed from the pointer's distance to the edge and scroll each frame while a drag is active (challenge 2). *Follow-up:* How do you stop when the pointer leaves the container?
8. How would you support dragging several selected items? *Hint:* Treat the selection as one block: remove it, insert it at the target and keep its internal order (challenge 1). *Follow-up:* What if the target lies inside the selection?

## Red flags

- Mouse-only reorder
- Losing focus after drop
- Ids lost or duplicated
- Ignoring touch scroll conflicts

## Challenges

1. **`createMultiReorder`**: move a selection block.
2. **`createAutoScrollReorder`**: edge auto-scroll model.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/16-drag-drop-reorder).

## Go further

- Pointer Events MDN
- [Chapter 14](../14-selection-and-focus/) tracking focus by id, so it stays on the item after a drop
