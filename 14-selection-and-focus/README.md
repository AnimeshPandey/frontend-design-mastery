# 14 · Selection & Focus

> Roving tabindex: one tab stop, arrow keys move the active option.

## The problem

A custom listbox with `tabIndex={0}` on every row makes Tab an obstacle course. Assistive tech and keyboard users need **one** tab entry, then arrows to move the active descendant — the WAI-ARIA **roving tabindex** pattern.

## How it works

![Diagram](../assets/14-selection-and-focus.svg)

- Exactly one item has `tabIndex=0`; others `-1`.
- Arrow keys change `activeIndex` (optional wrap).
- `aria-activedescendant` tracks the active option id.
- Tab enters/exits the widget once.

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

## How it's done in production

- WAI-ARIA APG [Listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/)
- `aria-activedescendant` vs moving DOM focus
- Chapter 11: keep active row mounted or scroll it into the window

## Interview angle

1. Keyboard-navigable list. *Follow-up:* Multi-select.
2. aria-activedescendant vs moving DOM focus.
3. Focus when virtualizing?
4. Nested widgets (menu in dialog).
5. Skip links and landmarks.
6. Mouse + keyboard parity.
7. Testing focus management.
8. Red flag: removing outlines.

## Red flags

- `tabIndex=0` on every row
- Mouse-only selection
- `outline: none` without a focus ring
- Ignoring wrap/Home/End expectations

## Challenges

1. **`createListboxWithTypeahead`** — jump-to-letter.
2. **`createComposite`** — nested composites.

## Go further

- APG composite widgets
- Chapter 21 focus trap for dialogs
