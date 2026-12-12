# 21 · Accessible Patterns

> Level: L3 · Part 4 · Builds on: 14

> FocusTrap cycles Tab inside a modal; LiveRegion records announcements.

## The problem

Custom modals that leave focus on the page behind them trap keyboard users in the wrong place. Closing without **restoring** focus to the opener is a common interview downgrade. Status updates need a **live region**, not only visual toast.

## How it works

![Diagram](../assets/21-accessible-patterns.svg)

- `FocusTrap.open(ids, openerId)` focuses the first id.
- `tab` / Shift+Tab cycle within `ids`.
- `close` restores the opener id.
- `LiveRegion.announce` appends polite messages.

Focus is stored as an id rather than a node, so the model stays framework-free. `close` restores the exact opener id saved on `open`, and the live region keeps an ordered log of what a screen reader would hear.

Announcement timing matters: screen readers can miss text inserted in the same tick a live region is created, so mount the region first and change its text afterwards; assertive messages interrupt speech, polite ones wait for a pause.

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

A trap alone does not hide the page behind it from assistive tech, so pair it with inert or aria-modal. Nested dialogs need a stack of traps and openers, otherwise closing the inner one drops focus to the page.

The custom select is the pattern teams most often rebuild badly. Since Chrome 135, CSS `appearance: base-select` lets you style a native `<select>`, its options and its `::picker(select)` popup while the browser keeps the keyboard handling, focus and accessibility semantics. Other engines do not support it yet and show the ordinary select instead, which is a working fallback, so treat the styling as progressive enhancement. Build an ARIA listbox or combobox by hand only when you need behavior a select cannot have, such as typing to filter.

**Model limits:** a focus trap and a polite live region over ids; it omits inert backgrounds, assertive announcements, real screen-reader timing and nested dialogs.

## How it's done in production

- APG [Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- ARIA live regions
- `inert` attribute
- MDN [ARIA live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions): polite, assertive, and when announcements are dropped
- MDN [`<dialog>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog): native modal behaviour, focus handling and `inert` backdrop
- MDN [`prefers-reduced-motion`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion): respecting motion settings in carousels and dialogs
- MDN [Customizable select elements](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select) and Chrome's [customizable select](https://developer.chrome.com/blog/a-customizable-select): styling a native select with `appearance: base-select`

## Interview angle

1. How would you build an accessible modal dialog? *Hint:* Use role dialog with aria-modal, move focus in, trap Tab, close on Escape and restore focus to the opener. *Follow-up:* Nested popovers.
2. When do you use polite versus assertive live regions? *Hint:* Polite waits for the screen reader to finish and suits status updates, while assertive interrupts and is reserved for urgent errors. *Follow-up:* Which would you use for a form validation error?
3. Why does focus restoration after close matter? *Hint:* Without it, keyboard and screen reader users are dropped at the top of the page and lose their place. *Follow-up:* How do you restore focus if the opener was removed?
4. How do you defend a custom widget when an APG pattern exists? *Hint:* Start from the APG pattern and justify each deviation with a user need, keeping the same roles, states and keys. *Follow-up:* What would make you reject the APG pattern?
5. How should reduced-motion preferences change a carousel? *Hint:* Respect prefers-reduced-motion by pausing auto-advance and removing slide animations while keeping controls reachable. *Follow-up:* What if the carousel carries essential content?
6. How do you avoid conveying information by colour alone, and check contrast? *Hint:* Add text, icons or patterns to colour cues and verify at least 4.5:1 contrast for body text. *Follow-up:* Where does contrast fail most often in design systems?
7. Are axe and a keyboard pass enough to call a dialog accessible? *Hint:* No; automated tools catch only part of the issues, so add a keyboard walkthrough and a screen reader pass. *Follow-up:* What would you add to a CI gate?
8. How does a notifications panel use live regions? *Hint:* A polite region announces coalesced counts such as three unread notifications instead of every raw event. *Follow-up:* How do you stop announcement spam during a burst?

## Red flags

- `outline: none` without replacement
- Inaccessible custom selects
- Focus lost on close
- Assertive spam for routine status

## Challenges

1. **`createNestedFocusTrap`**: a stack of traps, so closing the inner dialog returns focus to the outer one.
2. **`createQueuedLiveRegion`**: an assertive message clears the queued polite ones.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/21-accessible-patterns).

## Go further

- Chapter 14 roving tabindex
- Design 04 notifications
