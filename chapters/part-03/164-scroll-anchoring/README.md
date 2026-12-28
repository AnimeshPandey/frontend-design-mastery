# 164 · Measured Rows and Scroll Anchoring

> Level: L5 · Part 3 · Builds on: 11

## The problem

A chat opens at the newest message. Messages have very different heights: one line, a block of code, a picture. A virtual list renders only a few of them, so it has to guess the height of the rest. The reader scrolls up, rows get measured, and the text jumps under their eyes. Older messages load, and a different message is on screen.

In the demo, 1,000 messages are guessed at 60 px each and are really 40 to 200 px. A list that keeps the scroll position as a number of pixels moves the text by itself on 39 of 40 scroll steps. Interview rounds that ask you to design a chat or a feed reach this within a few questions.

## How it works

![Diagram: note the row and offset, then measure or add rows, then put that row back](diagram.svg)

**Guess, then measure.** Every row starts at an estimate. When it is rendered the list learns its real height, for example from a `ResizeObserver`, and replaces the guess.

**Keep offsets cheap to change.** The top of row `i` is the sum of the heights before it. A plain prefix sum array must be rewritten from the changed row to the end. A binary indexed (Fenwick) tree changes one height and finds the row at a position in O(log n): in the demo, 1,000 changes in 100,000 rows write under 10,000 cells against about 50 million.

**Keep a row, not a pixel.** A pixel position means nothing once heights above it change. Before the change, note the **anchor**: the key of the row at the top and how far into it the viewport starts. After the change, set `scrollTop` to that row's new top plus the offset. A key survives rows being added above; an index does not.

**The browser already tries to help.** With CSS scroll anchoring the browser picks an element in view and adjusts the scroll position when content above it changes size. Here is where it holds and where it fails, measured by the lab in Chromium and Firefox with five 40 px rows added at the start of the list. The reader in the middle has row m10 at the top:

| Situation | Row at the top afterwards |
|---|---|
| Reader in the middle, nothing else | `m10`: the browser held it |
| `scrollTop` is 0 | `new0`: nothing is anchored at the start of the scroll area |
| `scrollTop` is 1 | `m0`: one pixel down is enough |
| The code replaced every row element | `m5`: the anchor element is gone |
| The code then ran `scrollTop += addedHeight` | `m15`: corrected twice |

The last line is the bug that works on one machine and fails on another. The browser has already moved by the time the code reads `scrollTop`, so adding the height moves it again. WebKit only gained `overflow-anchor` in Safari 27, so older Safari needs the code to do the work, and the same line is right there.

So give the position **one owner**. If the list manages it, set `overflow-anchor: none` on the scroller and restore the row yourself, in the same frame as the change. If the browser manages it, do not add your own correction for rows added above, and do not replace row elements that stay. You still have to handle `scrollTop` 0, following new messages at the bottom, and browsers without anchoring.

## The code

- [`Offsets`](scroll-anchor.ts): the tree of row heights
- [`anchorAt` and `scrollTopFor`](scroll-anchor.ts): note the reader's place, then put it back
- [`scrollUp` and `prepend`](scroll-anchor.ts): the two ways a chat moves, with either strategy

The browser lab runs the table above in real engines:

```bash
npx playwright test chapters/part-03/164-scroll-anchoring
```

## Run it

```bash
npx tsx chapters/part-03/164-scroll-anchoring/demo.ts
npx vitest run chapters/part-03/164-scroll-anchoring
```

<!-- demo-output:start -->
```text
MODEL: 1,000 chat messages from 40 to 200 px tall, each guessed at 60 px until rendered
[1/4] The scrollbar before anything is measured
list height  px    
-----------  ------
guessed      60000 
real         119991
short by     59991 
[2/4] Scrolling up from the newest message, 300 px at a time, 40 times
on measuring    jumps  text moved by itself, px  worst jump, px
--------------  -----  ------------------------  --------------
keep the pixel  39     11471                     566           
keep the row    0      0                         0             
[3/4] 20 older messages arrive while m5 is at the top
on prepend      message at the top afterwards
--------------  -----------------------------
keep the pixel  old5                         
keep the row    m5                           
[4/4] Cost of 1,000 height changes in a list of 100,000 rows
structure            cells written
-------------------  -------------
prefix sum array     49951223     
binary indexed tree  8783         

RESULT: keeping the pixel moved the text 39 times, 11471 px in all; keeping the row moved it 0 px.
        after a prepend the pixel strategy shows old5 and the row strategy still shows m5.
        1,000 height changes wrote 8783 tree cells against 49951223 array cells.
```
<!-- demo-output:end -->

## Trade-offs

Native anchoring costs no code and handles late images and fonts, but it does nothing at the very start of the scroll area and loses its place when elements are replaced. Your own anchor is exact and works the same everywhere, but it must run for every change above the reader, and a missed one is a jump. A better estimate, such as the average of the rows measured so far, makes each correction smaller and the scrollbar less wrong; it does not remove the need to anchor. A plain array is fine for a few thousand rows that rarely change. Not virtualizing at all, with `content-visibility: auto` and `contain-intrinsic-size: auto 60px`, keeps every row in the document, so the browser can find text and anchor to it, while it skips rendering the rows off screen.

**Model limits:** one vertical list; a row's real height is known as soon as it is rendered, so pictures that load later are left out; no smooth or momentum scrolling, sticky headers, horizontal overflow or rows that are removed while anchored.

## How it's done in production

- [CSS Scroll Anchoring Module Level 1](https://drafts.csswg.org/css-scroll-anchoring/): how the anchor node is chosen, and when none is
- [MDN: `overflow-anchor`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow-anchor): turning native anchoring off for one element
- [MDN: `ResizeObserver`](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver): learning that a row's size changed
- [MDN: `contain-intrinsic-size`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/contain-intrinsic-size): a placeholder size the browser replaces with the remembered real one
- [GitHub: Rendering huge pull requests](https://github.blog/engineering/user-experience/rendering-huge-pull-requests-in-the-github-copilot-app/): measured rows and anchoring by identity in a large diff viewer

## Interview angle

1. A virtualized chat jumps when you scroll up. Why? *Hint:* Rows above are measured as they appear and are not the guessed height, so the same pixel is now different text. *Follow-up:* How would a test measure the jump?
2. Older messages load above. How do you keep the reader's place? *Hint:* Note the key and offset of the top row, add the rows, set `scrollTop` from that row's new top. *Follow-up:* What if the anchor message was deleted in the meantime?
3. Why does the browser's scroll anchoring not save you when the reader is at the top? *Hint:* No anchor is selected while the box is at the start of its scroll area; one pixel down it holds. *Follow-up:* If you load older messages when the reader nears the top, at what point do you start?
4. `scrollTop += addedHeight` works in one browser and jumps in another. Why? *Hint:* One had already anchored, so the height was added twice. *Follow-up:* How do you decide who owns the scroll position?
5. You have 100,000 rows of different heights. How do you find the row at a given `scrollTop`? *Hint:* Search prefix sums; a binary indexed tree keeps both the search and an update at O(log n). *Follow-up:* When is a plain array enough?
6. A new message arrives. Should the list scroll? *Hint:* Only if the reader was at the bottom, within a few pixels. *Follow-up:* How do you tell everyone else that something arrived?
7. Why anchor on a key and not an index? *Hint:* Adding rows above shifts every index; the key still names the same message. *Follow-up:* What makes a bad key?
8. What does a test without layout miss here? *Hint:* Heights are all zero, so nothing can move; the engines also differ. *Follow-up:* What would you assert in a real browser?

## Red flags

- Saving `scrollTop` before a data change and writing it back after
- `scrollTop += delta` with native anchoring still on
- Using the array index as the row key
- Assuming all rows are the same height in a list of user content
- Re-creating every row element on each update and expecting the browser to hold the place
- Scrolling to a new message while the reader is reading older ones

## Challenges

1. **`afterAppend`**: given `{ scrollTop, viewport, total }`, the height of a new message and a tolerance, return the new `scrollTop`: follow the new message only if the reader was at the bottom.
2. **`survivingAnchor`**: given the keys before and after a change and the anchor key, return the key to hold on to: the same one, else the next that survived, else the one before, else `null`.

```bash
npx vitest run --config vitest.challenges.config.ts 164-scroll-anchoring
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/164-scroll-anchoring).

## Go further

- [Chapter 11](../11-virtualized-list/) (virtualized list): the window this chapter adds real heights to
- [Chapter 12](../12-infinite-scroll/) (infinite scroll): when to ask for the next page
- [CSS Scroll Anchoring: suppression triggers](https://drafts.csswg.org/css-scroll-anchoring/#suppression-triggers): the style changes that cancel an adjustment
