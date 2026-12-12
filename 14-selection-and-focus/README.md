# 14 · Selection & Focus

> Level: L3 · Part 3 · Builds on: 13

> Roving tabindex: one tab stop, arrow keys move the active option.

## The problem

A custom listbox with `tabIndex={0}` on every row makes Tab an obstacle course. Assistive tech and keyboard users need **one** tab entry, then arrows to move the active descendant: the WAI-ARIA **roving tabindex** pattern.

## How it works

![Diagram](../assets/14-selection-and-focus.svg)

- Exactly one item has `tabIndex=0`; others `-1`.
- Arrow keys change `activeIndex` (optional wrap).
- `aria-activedescendant` tracks the active option id.
- Tab enters/exits the widget once.

The active option is tracked by id rather than DOM focus, so the container keeps focus while screen readers announce the highlighted option. Home and End jump to the ends, and selection is separate state from the active item.

Each option exposes a name, role and value (its text, `role="option"` and `aria-selected`) so assistive technology can announce what it is and whether it is selected.

## The code

- [`createListbox`](selection-and-focus.ts) / `RovingTabindex`

## Run it

```bash
npx tsx 14-selection-and-focus/demo.ts
npx vitest run 14-selection-and-focus
```

<!-- demo-output:start -->
```text
SIMULATION: 5-option listbox with roving tabindex
[1/3] Arrow keys move the active index
action            activeIndex  aria-activedescendant
----------------  -----------  ---------------------
start             0            option-0             
ArrowDown         1            option-1             
ArrowDown         2            option-2             
ArrowUp           1            option-1             
End/setActive(4)  4            option-4             
ArrowDown wrap    0            option-0             
[2/3] Tab stops among items
index  tabIndex
-----  --------
0      0       
1      -1      
2      -1      
3      -1      
4      -1      
[3/3] What the numbers mean
  Tab enters once (one tabIndex=0); arrows move focus/selection inside.

RESULT: activeIndex=0; tabIndex=0 count=1; aria-activedescendant=option-0.
        Arrow keys move active index; only one tabIndex=0 among items.
```
<!-- demo-output:end -->

## Trade-offs

| | Roving tabindex | Focus every row |
|---|---|---|
| Tab stops | 1 | N |
| Implementation | Index + tabIndex sync | Simpler but worse UX |
| Virtualization | Must sync window ↔ active | Same problem, worse |

Roving tabindex asks you to keep two things in sync, the active index and the tabIndex attributes, and it needs extra care once rows are virtualized. aria-activedescendant keeps real focus on the container, which suits long lists but behaves less consistently across screen readers.

**Model limits:** focus and selection as ids in one listbox; it omits real screen-reader output, typeahead by letter, multi-select ranges and differences between assistive technologies.

## How it's done in production

- WAI-ARIA APG [Listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/)
- `aria-activedescendant` vs moving DOM focus
- Chapter 11: keep active row mounted or scroll it into the window
- WAI-ARIA APG [Developing a keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/): roving tabindex vs `aria-activedescendant`
- MDN [`aria-activedescendant`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-activedescendant): what assistive tech announces
- MDN [`tabindex`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/tabindex): why `0` and `-1` are the only values you need

## Interview angle

1. How would you implement a keyboard-navigable list? *Hint:* Use a roving tabindex or aria-activedescendant, handle Arrow, Home and End, and keep exactly one tab stop. *Follow-up:* Multi-select.
2. When do you use aria-activedescendant instead of moving DOM focus? *Hint:* activedescendant keeps real focus on the container and suits virtualization, while moving focus is sturdier for screen readers but needs the row to exist. *Follow-up:* What breaks if the active row unmounts?
3. How do you manage focus when the list is virtualized? *Hint:* Keep the active row mounted or scroll it into the window, and expose aria-setsize and aria-posinset so the full length is announced. *Follow-up:* How do you move to an item that is not rendered yet?
4. What are the focus rules for nested widgets, such as a menu inside a dialog? *Hint:* Focus moves into the innermost widget on open, Escape returns it to the opener, and the outer composite keeps its own tab stop. *Follow-up:* Who owns the Escape key?
5. When do skip links and landmark roles matter in a UI design interview? *Hint:* Skip links bypass repeated navigation and landmarks let screen reader users jump regions, which matters once a page has several composites. *Follow-up:* Where would the skip link point on a dashboard?
6. How do you keep mouse and keyboard selection in parity? *Hint:* A click sets the same active and selected state that arrow keys set, so one state machine serves both inputs. *Follow-up:* How do you handle shift-click range selection from the keyboard?
7. How do you test focus management? *Hint:* Assert document.activeElement or aria-activedescendant after each key event, and test the single tab stop in a real browser lab. *Follow-up:* What can a unit test not tell you about focus?
8. Why is removing focus outlines a red flag, and what replaces them? *Hint:* Keyboard users lose their place without a visible indicator, so keep or restyle the outline instead of removing it. *Follow-up:* What contrast does a focus ring need?

## Red flags

- `tabIndex=0` on every row
- Mouse-only selection
- `outline: none` without a focus ring
- Ignoring wrap/Home/End expectations

## Challenges

1. **`createListboxWithTypeahead`**: jump-to-letter.
2. **`createComposite`**: nested composites.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/14-selection-and-focus).

## Go further

- APG composite widgets
- [Chapter 21](../21-accessible-patterns/) focus trap for dialogs
