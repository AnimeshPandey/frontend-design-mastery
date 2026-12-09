# 21 · Accessible Patterns

> FocusTrap cycles Tab inside a modal; LiveRegion records announcements.

## The problem

Custom modals that leave focus on the page behind them trap keyboard users in the wrong place. Closing without **restoring** focus to the opener is a common interview downgrade. Status updates need a **live region**, not only visual toast.

## How it works

![Diagram](../assets/21-accessible-patterns.svg)

- `FocusTrap.open(ids, openerId)` focuses the first id.
- `tab` / Shift+Tab cycle within `ids`.
- `close` restores the opener id.
- `LiveRegion.announce` appends polite messages.

## The code

- [`createFocusTrap`](accessible-patterns.ts)
- [`createLiveRegion`](accessible-patterns.ts)

## Run it

```bash
npx tsx 21-accessible-patterns/demo.ts
npx vitest run 21-accessible-patterns
```

<!-- demo-output:start -->
```text
SIMULATION: modal focus trap + polite live region
[1/3] Tab cycles inside the dialog
step  focusId
----  -------
0     cancel 
1     confirm
2     close-x
3     cancel 
4     close-x
[2/3] Close restores opener; live region log
metric                   value         
-----------------------  --------------
restored focus           open-modal-btn
trap active after close  false         
announcements            2             
last announcement        Settings saved
[3/3] What the numbers mean
  Focus never leaves the trap while open; close returns to the opener control.

RESULT: cycle cancel→confirm→close-x→cancel→close-x; restored=open-modal-btn; announcements=2.
        Open modal → Tab cycles inside; close → focus restored; polite live region records announcements.
```
<!-- demo-output:end -->

## Trade-offs

| | Focus trap | Inert background |
|---|---|---|
| Tab | Cycles inside | Also needs inert/aria-modal |
| Restore | Must save opener | Same |
| Nested | Stack traps carefully | Harder |

## How it's done in production

- APG [Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- ARIA live regions
- `inert` attribute

## Interview angle

1. Accessible modal. *Follow-up:* Nested popovers.
2. Polite vs assertive live regions.
3. Focus restore after close.
4. Defend a custom widget vs APG.
5. Reduced motion carousels.
6. Contrast vs info-not-by-color.
7. axe + keyboard — enough?
8. Notifications + live regions.

## Red flags

- `outline: none` without replacement
- Inaccessible custom selects
- Focus lost on close
- Assertive spam for routine status

## Challenges

1. **`createNestedFocusTrap`** — nested traps.
2. **`createQueuedLiveRegion`** — assertive clears polite.

## Go further

- Chapter 14 roving tabindex
- Design 04 notifications
