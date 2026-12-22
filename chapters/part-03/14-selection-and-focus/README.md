# 14 · Selection & Focus

> Level: L3 · Part 3 · Builds on: 13

> Roving tabindex: one tab stop, arrow keys move the active option.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/14-selection-and-focus/). Bug cases on this topic: [Command Palette for Power Users](https://frontendcasebook.com/command-palette-keyboard/).
<!-- casebook:end -->

## The problem

A custom listbox with `tabIndex={0}` on every row makes Tab an obstacle course. Assistive tech and keyboard users need **one** tab entry, then arrows to move the active option: the **roving tabindex** technique from the [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_roving_tabindex).

## How it works

![Diagram](diagram.svg)

- Exactly one item has `tabIndex=0`; others `-1`.
- Arrow keys change `activeIndex` (optional wrap).
- Or, instead, `aria-activedescendant` on the focused container names the active option's id. The model computes both; a widget uses one.
- Tab enters/exits the widget once.

With `aria-activedescendant`, the active option is tracked by id rather than DOM focus, so the container keeps focus while screen readers announce the highlighted option. Home and End jump to the ends, and selection is separate state from the active item.

Each option exposes a name, role and value, as [WCAG 4.1.2](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) asks: its text as the name, `role="option"`, and its selected state in `aria-selected`, so assistive technology can announce what it is and whether it is selected.

The third comparison counts key presses in a 50-option list, starting from the control before it. Making every option a tab stop meant 51 presses of Tab just to get past the list, which is why a composite widget takes one tab stop; roving tabindex made it 2. Inside the list, arrows alone needed 25.5 presses on average and 50 at worst to reach an option. Home and End brought that to 13.5, and Page Up and Page Down by 10 to 4.9, never more than 8. Jumping by first letter, challenge 1, is the other common shortcut.

## The code

- [`createListbox`](selection-and-focus.ts) / `RovingTabindex`

## Run it

```bash
npx tsx chapters/part-03/14-selection-and-focus/demo.ts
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
[3/3] Reaching any of 50 options, and getting past the list, from the control before it
keyboard model                                          mean keys to reach an option  worst keys  keys to Tab past the list
------------------------------------------------------  ----------------------------  ----------  -------------------------
every option a tab stop                                 25.5                          50          51
roving tabindex, arrow keys                             25.5                          50          2
roving, arrows plus Home and End                        13.5                          26          2
roving, arrows, Home, End, Page Up and Page Down by 10  4.9                           8           2

RESULT: activeIndex=0; tabIndex=0 count=1; aria-activedescendant=option-0.
        Arrow keys move active index; only one tabIndex=0 among items.
        50 options: every option a tab stop took 51 presses to get past the list; roving took 2; reaching an option took 25.5 keys on average with arrows, 13.5 with Home and End, 4.9 with paging (worst 8).
```
<!-- demo-output:end -->

## Trade-offs

| | Roving tabindex | Focus every row |
|---|---|---|
| Tab stops | 1 | N |
| Implementation | Index + tabIndex sync | Simpler but worse UX |
| Virtualization | Must sync window ↔ active | Same problem, worse |

Roving tabindex asks you to keep two things in sync, the active index and the tabIndex attributes, and it needs extra care once rows are virtualized. aria-activedescendant keeps real focus on the container, so focus survives rows unmounting, but the active option must still be rendered and you scroll it into view yourself; roving tabindex gets that scrolling [from the browser](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_roving_tabindex).

One tab stop serves people passing the widget; Home, End and paging serve people using it. Long lists need both, and a list where paging still feels slow needs filtering or letter jumps.

**Model limits:** the active option as an id in one listbox; it omits selection, real screen-reader output, typeahead by letter, multi-select ranges and differences between assistive technologies. The key-count comparison assumes people take the shortest path and start from the first option each time.

## How it's done in production

- WAI-ARIA APG [Listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/)
- `aria-activedescendant` vs moving DOM focus
- Chapter 11: keep active row mounted or scroll it into the window
- WAI-ARIA APG [Developing a keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/): roving tabindex vs `aria-activedescendant`
- MDN [`aria-activedescendant`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-activedescendant): what assistive tech announces
- MDN [`tabindex`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/tabindex): why `0` and `-1` are the only values you need

## Interview angle

1. How would you implement a keyboard-navigable list? *Hint:* One tab stop with roving tabindex or `aria-activedescendant`, plus Arrow, Home and End: the demo kept exactly one `tabIndex=0` among 5 options. *Follow-up:* How does multi-select change it?
2. Why should a list be a single tab stop? *Hint:* With every option focusable, getting past 50 options took 51 Tab presses; with roving tabindex it took 2. *Follow-up:* Which widgets in a typical app follow this pattern?
3. Which keys make a long list usable? *Hint:* Arrows alone needed 25.5 presses on average for 50 options, Home and End 13.5, and paging by 10 brought it to 4.9 with 8 at worst. *Follow-up:* When is jumping by first letter (challenge 1) worth adding?
4. When do you use `aria-activedescendant` instead of moving DOM focus? *Hint:* It keeps real focus on the container, so focus is not dropped when rows unmount, but its id must still point at a rendered option; moving focus gets scroll-into-view from the browser. *Follow-up:* What breaks if the active row unmounts?
5. How do you manage focus when the list is virtualized? *Hint:* Keep the active row mounted or scroll it into the window, and expose `aria-setsize` and `aria-posinset` so the full length is announced. *Follow-up:* How do you move to an item that is not rendered yet?
6. What are the focus rules for nested widgets, such as a menu inside a dialog? *Hint:* Focus moves into the innermost widget on open, Escape returns it to the opener, and the outer composite keeps its own tab stop (challenge 2). *Follow-up:* Who owns the Escape key?
7. How do you keep mouse and keyboard selection in step? *Hint:* A click sets the same active and selected state that arrow keys set, so one state machine serves both inputs. *Follow-up:* How do you offer shift-click range selection from the keyboard?
8. How do you test focus management? *Hint:* Assert `document.activeElement` or `aria-activedescendant` after each key and check the single tab stop in a real browser; never remove the focus outline without a visible replacement. *Follow-up:* What can a unit test not tell you about focus?

## Red flags

- `tabIndex=0` on every row
- Mouse-only selection
- `outline: none` without a focus ring
- No Home/End in a list of more than five options

## Challenges

1. **`createListboxWithTypeahead`**: jump-to-letter.
2. **`createComposite`**: nested composites.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/14-selection-and-focus).

## Go further

- APG composite widgets
- [Chapter 21](../../part-04/21-accessible-patterns/) focus trap for dialogs
