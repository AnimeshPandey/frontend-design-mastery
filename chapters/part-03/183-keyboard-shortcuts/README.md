# 183 · Keyboard Shortcuts

> Level: L5 · Part 3 · Builds on: 14, 21

## The problem

A keyboard shortcut is often one line: `if (event.key === "k" && event.ctrlKey)`. It works for the person who wrote it. Then someone types Russian and the key marked K reports `л`. Someone types Japanese and the Enter that confirms a word sends their half written message. Someone on a Polish layout holds AltGr to type `ą` and a Ctrl+Alt shortcut fires instead. Someone types "e" into a search box and archives a conversation.

The demo counts it. Over five presses, matching `key` alone gives 2 wrong answers and matching `code` alone gives 2, because `key` follows the layout and `code` follows the physical key, and each is right for only some people. Over five more presses, four of them typing, a naive match fires a command on all five.

## How it works

![Diagram: Key event, then Normalise, then Scope stack](diagram.svg)

**Name the key.** `keyName` trusts the layout when it produced a printable ASCII character, so Dvorak and AZERTY users press the key with the letter on it. When a letter key produced something else, such as a Cyrillic letter or a Mac Option character, no Latin shortcut can be spelled with it, so it falls back to the physical key in `code`. `combo` writes the modifiers in one fixed order and drops Shift for shifted characters: `?` is `?` on every layout, wherever Shift is needed to type it. So `parse` refuses `shift+/`, which would never fire, and any modifier it does not know. Dropping an unknown one would bind the bare letter.

**Leave typing alone.** A press is ignored while an input method is composing, which covers `isComposing` and the `keyCode` 229 that some engines send when composition ends before the keydown. AltGr is detected by what it produced (`typedWithAltGr`), because Firefox on Windows sets the AltGraph flag for a real Ctrl+Alt too, and a Mac sets it for Option. In a text field only bindings that opted in can fire.

**Ask the innermost layer.** `createShortcuts` keeps a stack of scopes. A panel pushes one and its Escape wins over the page's Escape. A modal scope stops the search, so Ctrl+K cannot open a second surface behind a dialog. Each scope is popped by the function `pushScope` returned, so closing out of order removes the right one.

**Sequences.** `g i` waits after `g` for up to `chordMs`. A key that does not continue the sequence is read again as a first key, and neither Shift on its own nor the first key repeating breaks it. A held shortcut answers `held`: do nothing, and still call `preventDefault`, or holding Ctrl+S opens the browser's Save dialog. Two bindings where one is the start of the other cannot both work, so `add` throws: the demo's `"g" clashes with "g i"`.

**Say so.** `label` prints `⇧⌘P` or `Ctrl+Shift+P`, `help` lists what can fire now, and `setCharacterKeys(false)` turns off shortcuts made of characters alone, which WCAG 2.1.4 requires you to offer (turn off, remap, or only active on focus). `ariaKeys` returns `null` for a sequence: in `aria-keyshortcuts` a space means "or", so `g i` would claim that either key works. It also returns `null` for `?`, because the attribute names keys and which keys make that character depends on the layout.

## The code

- [`keyName`, `combo` and `parse`](keyboard-shortcuts.ts): one spelling for presses and shortcuts
- [`typedWithAltGr`](keyboard-shortcuts.ts): a character, or a command
- [`createShortcuts`](keyboard-shortcuts.ts): scopes, sequences, conflicts and the off switch
- [`label` and `ariaKeys`](keyboard-shortcuts.ts): what to tell people

## Run it

```bash
npx tsx chapters/part-03/183-keyboard-shortcuts/demo.ts
npx vitest run chapters/part-03/183-keyboard-shortcuts
```

<!-- demo-output:start -->
```text
MODEL: shortcuts over plain event objects, as a browser reports them
[1/5] Which key did the person mean?
who pressed               key  code  meant K  key === "k"  code === "KeyK"  keyName() === "k"
------------------------  ---  ----  -------  -----------  ---------------  -----------------
US, the key marked K      k    KeyK  yes      right        right            right
Dvorak, the key marked K  k    KeyV  yes      right        WRONG            right
Dvorak, the key marked T  t    KeyK  no       right        WRONG            right
Russian, the K position   л    KeyK  yes      WRONG        right            right
Mac, Option with K        ˚    KeyK  yes      WRONG        right            right

RESULT: wrong answers out of 5: key === "k" 2, code === "KeyK" 2, keyName() === "k" 0
[2/5] Keys that are typing, not commands
what happened                        a naive match        this handler
-----------------------------------  -------------------  -------------------
Enter that confirms a Japanese word  send message         left to the browser
Same, seen only as keyCode 229       send message         left to the browser
AltGr+A types ą on a Polish layout   select all accounts  left to the browser
The letter e in a search box         archive              left to the browser
The letter e on the list             archive              archive

RESULT: of 5 presses, 1 is a command
[3/5] One key, three layers
open                         Esc                   Ctrl+K
---------------------------  --------------------  -------------------
page                         clear the selection   open search
page + panel                 close the side panel  open search
page + panel + modal dialog  close the dialog      left to the browser

RESULT: after both close, Esc answers "clear the selection" again
[4/5] Sequences: "g i" goes to the inbox
pressed                        result
-----------------------------  -------------------
g, then i 300 ms later         go to inbox
g, then i 1500 ms later        left to the browser
g, then s                      go to sent
g, a pause of 1500 ms, then s  star

RESULT: "g" clashes with "g i" (go to inbox) in global
[5/5] Telling people, and letting them turn single keys off
shortcut     on a Mac  elsewhere     aria-keyshortcuts elsewhere
-----------  --------  ------------  ---------------------------
mod+k        ⌘K        Ctrl+K        Control+K
mod+shift+p  ⇧⌘P       Ctrl+Shift+P  Control+Shift+P
g i          G then I  G then I      (cannot be written)

RESULT: help lists 3 shortcuts with character keys on and 0 with them off
        Shift+/ on a US layout is the step "?"
```
<!-- demo-output:end -->

## Trade-offs

Following the layout respects what is printed on people's keys, and a shortcut chosen for where it sits, such as W A S D in a game, should use `code` instead. The fallback to the physical key gives Cyrillic and Greek users the same positions as a US keyboard, which may not be what their other software does, so let people remap. One handler on the document with scopes gives a single list, conflict checks and a help page. Listeners on each component are simpler and cannot see each other. Sequences add many shortcuts without modifiers, and they are hard to discover and slow for people who need longer between keys. Browsers and operating systems keep some combinations for themselves, so test each one you claim.

**Model limits:** presses are plain objects, so no real input method or layout is involved; only the keys `KeyA` to `KeyZ` have a fallback, so Option with a digit or `/` on a Mac does not match; some layouts type punctuation where US ones have letters (Greek types `;` at Q), and that position is then named by the punctuation; a layout that writes another script cannot type the sequence letters either, and this model maps them by position; nothing handles key release, which is the second challenge.

## How it's done in production

- [UI Events](https://w3c.github.io/uievents/): the keyboard events, `key`, `code` and composition
- [MDN: `keydown` and input methods](https://developer.mozilla.org/en-US/docs/Web/API/Element/keydown_event): why `keyCode` 229 is still checked
- [MDN: `getModifierState`](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/getModifierState): what AltGraph means on each system in Firefox
- [WCAG 2.2: Character Key Shortcuts](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html): turn off, remap, or only on focus
- [MDN: `aria-keyshortcuts`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-keyshortcuts): the format of the value
- [WAI-ARIA Authoring Practices: keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/): choosing shortcuts that do not collide with assistive technology

## Interview angle

1. A shortcut works for you and not for a user in Greece. Why? *Hint:* `key` follows the person's keyboard layout. *Follow-up:* What breaks if you switch to `code` for everyone?
2. Pressing Enter to confirm a Japanese word sends the message. Fix it. *Hint:* Composition events are still keydowns. *Follow-up:* Why is checking `isComposing` alone not always enough?
3. Where should the listener live in a large app? *Hint:* One dispatcher, bindings registered by whoever owns them. *Follow-up:* How does a component's binding disappear when it unmounts?
4. A dialog is open and Ctrl+K opens search behind it. What is missing? *Hint:* A layer order, and modal layers that stop the search. *Follow-up:* Which shortcuts should still work over a dialog?
5. How do you support `g i` next to `g`? *Hint:* You cannot without delaying `g` until the time limit. *Follow-up:* What happens to the sequence when focus moves to a text field?
6. What does accessibility require of single letter shortcuts? *Hint:* A way to turn them off or remap them, unless they only work on focus. *Follow-up:* Who triggers them by accident?
7. A user reports that the app ate their browser's shortcut. What do you change? *Hint:* Call `preventDefault` only when a command runs, and avoid reserved combinations. *Follow-up:* When is taking over Ctrl+S reasonable?
8. How would you test this? *Hint:* Plain press objects for the rules, then real browsers on two layouts and one input method by hand. *Follow-up:* Which of those would a synthetic event in a test miss?

## Red flags

- Matching `keyCode` numbers for letters
- Calling `preventDefault` on every keydown the app listens to
- Single letter shortcuts that fire while the person types
- No check for composition on Enter, Escape or the arrows
- A shortcut with no visible place to find it
- Components adding document listeners that never come off

## Challenges

1. **`remap`**: given `{command: keys}`, a command, new keys and the platform, return `{ ok: true, keys }` with the change made, or `{ ok: false, clashesWith }` when another command has the same keys or one is the start of the other. Empty keys remove the command's shortcut. Do not change the input.
2. **`createHold`**: for a key held to do something, such as Space to pan. `createHold(code, { start, stop })` returns `down(press)`, `up(press)` and `cancel()`. Start once, ignore repeats and text fields, end on the same physical key, and let `cancel` end it when the window loses focus.

```bash
npx vitest run --config vitest.challenges.config.ts 183-keyboard-shortcuts
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/183-keyboard-shortcuts).

## Go further

- [Chapter 14](../14-selection-and-focus/) (selection and focus): where the keyboard is, which is what a scope follows
- [Chapter 182](../182-tree-view-selection/) (tree view): arrow keys inside one widget
- [Chapter 21](../21-accessible-patterns/) (accessible patterns): the keys each widget is expected to answer
- [UI Events `code` values](https://w3c.github.io/uievents-code/): the names of the physical keys
