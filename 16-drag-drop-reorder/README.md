# 16 · Drag & Drop Reorder

> Level: L3 · Part 3 · Builds on: 14

> Pointer and keyboard reorder that always yields a permutation of ids.

## The problem

Reorderable lists often ship mouse-only HTML5 DnD, drop focus on release, and occasionally **lose or duplicate** ids under racey index math. The invariant: every reorder is a **permutation** of the same id set. Keyboard parity is required for a11y.

## How it works

![Diagram](../assets/16-drag-drop-reorder.svg)

- `beginDrag` → `hoverAt` → `drop` or `cancel`.
- `cancel` restores the pre-drag order.
- `moveWithKeyboard` applies the same permutation class.
- `isPermutation` checks no loss/dup.

The controller never touches the DOM: pointer and keyboard handlers both reduce to the same moves on an array of ids, which is what makes the permutation check easy. Hover only previews the target position, and the order commits on drop.

The HTML drag and drop API has no keyboard path and behaves differently with touch, so list libraries usually build on Pointer Events, with `setPointerCapture` and `touch-action: none` on the handle. Keyboard users need a mode of their own: Space or Enter picks an item up, the arrow keys move it, Space drops it and Escape cancels, with each step announced in a live region ("Moved Invoice 4 to position 2 of 7"). dnd-kit, for example, ships pointer and keyboard sensors and screen reader announcements.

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

Pointer-driven reorder feels direct but fights touch scrolling and needs announcements for screen reader users. Explicit move controls and keyboard shortcuts are more discoverable for assistive tech and should ship alongside dragging, not instead of it.

**Model limits:** reordering ids in one flat list; it omits nested and cross-list drops, auto-scroll near edges, touch gestures and announcing the result to screen readers.

## How it's done in production

- MDN [Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events): one model for mouse, touch and pen
- MDN [HTML Drag and Drop API](https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API): what the native API gives you and where it stops
- MDN [`setPointerCapture`](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture): keep receiving moves when the pointer leaves the item
- MDN [`touch-action`](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action): stop the browser scrolling instead of dragging

## Interview angle

1. How would you design a reorderable list? *Hint:* Keep order as an array of ids, drive pointer and keyboard through the same move function, and let cancel restore the original order. *Follow-up:* What changes on touch devices?
2. Why do many teams avoid the HTML5 drag-and-drop API? *Hint:* Native DnD has weak touch support, little control over the drag image, no built-in keyboard path and inconsistent behaviour across browsers. *Follow-up:* When is HTML5 DnD still the right tool, such as file drops?
3. What keyboard alternative does accessibility require, and how do you build it? *Hint:* Offer keyboard moves such as Alt+Arrow, or explicit move buttons, that apply the same permutation as dragging. *Follow-up:* How do you announce the new position after a keyboard move?
4. How do you auto-scroll when dragging near the list edges? *Hint:* Compute scroll speed from the pointer's distance to the container edge and scroll each frame while a drag is active. *Follow-up:* How do you stop the scroll when the pointer leaves the container?
5. How would you support dragging a multi-selection? *Hint:* Treat the selected block as one unit, remove it, insert it at the target and keep its internal order. *Follow-up:* What if the target lies inside the selection?
6. How do droppable zones and cancel semantics work? *Hint:* Each zone accepts a set of ids, and dropping outside any zone or pressing Escape restores the pre-drag order. *Follow-up:* How do you show that a drop target is invalid?
7. How do you combine virtualization with a drag preview? *Hint:* Render the drag preview in a separate layer and compute targets from item offsets, since offscreen rows are not mounted. *Follow-up:* What happens when the drag target row is not mounted?
8. How do you announce a reorder to screen reader users? *Hint:* Send a polite live-region message such as moved item 3 to position 7 of 12 after each committed move. *Follow-up:* Would you also announce intermediate hover positions?

## Red flags

- Mouse-only reorder
- Losing focus after drop
- Ids lost or duplicated
- Ignoring touch scroll conflicts

## Challenges

1. **`createMultiReorder`**: move a selection block.
2. **`createAutoScrollReorder`**: edge auto-scroll model.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/16-drag-drop-reorder).

## Go further

- Pointer Events MDN
- [Chapter 14](../14-selection-and-focus/) focus after drop
