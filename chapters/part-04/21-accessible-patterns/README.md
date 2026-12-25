# 21 · Accessible Patterns

> Level: L3 · Part 4 · Builds on: 14

> FocusTrap cycles Tab inside a modal; LiveRegion records announcements.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/21-accessible-patterns/). Bug cases on this topic: [Alt Text vs Decorative Images](https://frontendcasebook.com/alt-text-decorative/), [aria-live for Form Errors](https://frontendcasebook.com/aria-live-polite-errors/), [Contrast Is Not Enough](https://frontendcasebook.com/color-contrast-not-alone/), [:focus-visible vs outline: none](https://frontendcasebook.com/focus-visible-not-outline-none/).
<!-- casebook:end -->

## The problem

Custom modals that leave focus on the page behind them trap keyboard users in the wrong place. Closing without **restoring** focus to the opener is a common interview downgrade. Status updates need a **live region**, not only visual toast.

## How it works

![Diagram: trap, then cycle, then restore](diagram.svg)

- `FocusTrap.open(ids, openerId)` focuses the first id.
- `tab` / Shift+Tab cycle within `ids`.
- `close` restores the opener id.
- `LiveRegion.announce` appends polite messages.

Focus is stored as an id rather than a node, so the model stays framework-free. `close` restores the exact opener id saved on `open`, and the live region keeps an ordered log of what a screen reader would hear.

Announcement timing matters: screen readers can miss text inserted in the same tick a live region is created, so mount the region first and change its text afterwards; assertive messages interrupt speech, polite ones wait for a pause.

The third comparison asks what a notifications panel should say. `burstyEvents` produces 109 notifications over 30 minutes in bursts, and `announceRun` plays them through one speech channel, 1.8 s per message and 1.2 s per count. Announcing every event spoke for 196.2 s, and because each message waited for the one before, a notification was heard 3901 ms after it arrived on average. Replacing the live region's text on each event kept speech short but silently dropped 55 of the 109, every one overwritten before the screen reader reached it. Waiting for 1 s of quiet and then announcing a count ("4 new messages") needed 31 utterances and 37.2 s of speech with nothing lost. Announcing the first message at once and then a count of the rest cut the mean delay to 1318 ms for 83.4 s of speech.

## The code

- [`createFocusTrap`](accessible-patterns.ts)
- [`createLiveRegion`](accessible-patterns.ts)

## Run it

```bash
npx tsx chapters/part-04/21-accessible-patterns/demo.ts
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
[3/3] 30 minutes of bursty notifications read by a screen reader
announcing                                    utterances  seconds of speech  mean delay ms  events never conveyed
--------------------------------------------  ----------  -----------------  -------------  ---------------------
announce every event                          109         196.2              3901           0
replace the region's text on each event       54          97.2               427            55
after 1 s of quiet, announce a count          31          37.2               1665           0
announce the first, then a count of the rest  54          83.4               1318           0

RESULT: cycle cancel→confirm→close-x→cancel→close-x; restored=open-modal-btn; announcements=2.
        Open modal → Tab cycles inside; close → focus restored; polite live region records announcements.
        109 notifications: announcing each took 196.2 s of speech and 3901 ms of delay on average; replacing the text dropped 55; a count after 1 s of quiet 37.2 s in 31 utterances; the first message then a count 1318 ms.
```
<!-- demo-output:end -->

## Trade-offs

| | Focus trap | Inert background |
|---|---|---|
| Tab | Cycles inside | Skips the page, then goes to browser controls |
| Restore | Must save opener | Same |
| Nested | Stack traps carefully | Harder |

A trap alone does not hide the page behind it from assistive tech, so pair it with inert or aria-modal. Nested dialogs need a stack of traps and openers, otherwise closing the inner one drops focus to the page.

For a modal, start from the native `<dialog>` element and [`showModal()`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal), in every major browser since Chrome 37, Firefox 98 and Safari 15.4: the browser makes the rest of the page inert, closes the dialog on Escape and returns focus to the element that had it before, so none of this chapter's trap code is needed. Tab can still leave for the browser's own controls, as in the inert column above. The [`closedby="any"`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/closedBy) attribute adds closing on a click or tap outside the dialog, in Chrome 134, Firefox 141 and Safari 27.3; older browsers ignore it, so keep a visible close button.

Teams often rebuild the select from scratch just to style it. Since Chrome 135, CSS `appearance: base-select` lets you style a native `<select>`, its options and its `::picker(select)` popup while the browser keeps the keyboard handling, focus and accessibility semantics. Safari added it in version 27; Firefox has not shipped it yet and shows the ordinary select instead, which is a working fallback, so treat the styling as progressive enhancement. Build an ARIA listbox or combobox by hand only when you need behavior a select cannot have, such as typing to filter.

Batch announcements by time, not by event: a screen reader speaks one thing at a time, so every extra utterance delays the next and talks over the person using the page. Count the batch, and keep the details in the panel, where they can be read at the user's pace.

**Model limits:** a focus trap and a polite live region over ids; it omits inert backgrounds, assertive announcements, real screen-reader timing and nested dialogs. The announcement comparison gives every message the same speaking time and assumes the screen reader speaks the region's current text once it is idle.

## How it's done in production

- APG [Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- MDN [ARIA live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions): polite, assertive, and when announcements are dropped
- MDN [`<dialog>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog): native modal behaviour, focus handling and making the rest of the page `inert`
- MDN [`prefers-reduced-motion`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion): detecting the user's setting to minimize non-essential motion
- MDN [Customizable select elements](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select) and Chrome's [customizable select](https://developer.chrome.com/blog/a-customizable-select): styling a native select with `appearance: base-select`

## Interview angle

1. How would you build an accessible modal dialog? *Hint:* Prefer `<dialog>` with `showModal()`, which makes the page inert, closes on Escape and restores focus; built by hand, use role dialog with `aria-modal`, move focus in, trap Tab, close on Escape and restore focus to the opener: the demo cycled cancel, confirm, close and back, and restored the open button. *Follow-up:* How do nested dialogs change it (challenge 1)?
2. When do you use polite and when assertive live regions? *Hint:* Polite waits for a pause in speech or typing and suits status updates; assertive interrupts and is reserved for urgent errors (challenge 2 queues both). *Follow-up:* Which would you use for a form validation error?
3. Why does focus restoration after close matter? *Hint:* Without it, focus falls back to the document body, so keyboard and screen reader users lose their place. *Follow-up:* Where does focus go if the opener was removed?
4. How should a notifications panel announce a burst? *Hint:* Announcing every event spoke for 196.2 s over 30 minutes and each message waited 3901 ms on average; a count after 1 s of quiet needed 37.2 s. *Follow-up:* How long should the quiet period be?
5. What goes wrong if you simply replace the live region's text? *Hint:* Text overwritten before the screen reader reaches it is never spoken: 55 of 109 notifications were dropped silently. *Follow-up:* How would you notice this in testing?
6. How do you keep the first notification prompt without spamming? *Hint:* Announce the first message at once and count the rest: mean delay 1318 ms against 1665 ms for a count alone. *Follow-up:* When would you announce nothing at all?
7. When would you build a custom select instead of styling the native one? *Hint:* `appearance: base-select` styles the native select in supporting browsers while keeping its keyboard handling and semantics; build an ARIA listbox only for behavior a select cannot have. *Follow-up:* What do other browsers show meanwhile?
8. Are axe and a keyboard pass enough to call a dialog accessible? *Hint:* No: automated tools catch only part of the issues, so add a keyboard walkthrough and a screen reader pass. *Follow-up:* What would you add to a CI gate?

## Red flags

- `outline: none` without replacement
- Inaccessible custom selects
- Focus lost on close
- Assertive spam for routine status

## Challenges

1. **`createNestedFocusTrap`**: a stack of traps, so closing the inner dialog returns focus to the outer one.
2. **`createQueuedLiveRegion`**: an assertive message clears the queued polite ones.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-04/21-accessible-patterns).

## Go further

- [Chapter 14](../../part-03/14-selection-and-focus/) roving tabindex
- Design 04 notifications
