# 190 · A Swipe That Does Not Fight the Scroll

> Level: L5 · Part 3 · Builds on: 16

## The problem

A mail list archives a row when you swipe it sideways. People scroll that list with a thumb, and a thumb moves in an arc. If the code only asks how far sideways the finger went, a long scroll archives a message. It also archives one when the person swipes, changes their mind and swipes back, and when the browser takes the touch away.

In the demo, a row 320 px wide sees seven recorded gestures. Distance alone archives three rows nobody asked for and misses one quick flick.

## How it works

![Diagram: pointer events, then recogniser, then row action](diagram.svg)

The recogniser is a function from a state and one pointer event to a new state and, sometimes, a decision. It has four states: `idle`, `pending`, `swiping` and `ignored`.

**Decide nothing on the way down.** A finger that has just landed may be a tap, a scroll or a swipe. Acting on the down event also takes away the person's chance to back out, which is what [WCAG 2.5.2](https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html) protects.

**Wait for the slop, then lock an axis.** A resting finger wobbles. After it has moved 10 px, `axisOf` asks which way. Mostly vertical means the gesture is a scroll, and it stays one however far it drifts sideways later.

**Expect a lost up event.** A mouse released outside the row, before you captured it, may never report `pointerup` there. A new `down` from the same pointer, or from a new primary one, starts over. A second finger is not primary and is ignored.

**Cancel undoes.** The browser sends `pointercancel` when it takes the pointer, usually because it started to pan or zoom. A cancelled swipe springs back. It never commits.

**Far or fast.** A long slow drag commits by distance, 40% of the width here. A short flick commits by speed. Speed is measured over the last 100 ms before release, so a finger that flicked and then rested has none. A fast move back towards the start is a change of mind, even from far out, and so is dragging back past the start.

**Tell the browser which axis is yours.** None of this runs if the browser takes the touch first. With the default `touch-action: auto`, it may pan in any direction, and it decides early. These are results from Chromium 159 on 30 December 2026. Touch input was sent through the DevTools protocol, ten moves per gesture, on a page that can scroll down but not sideways:

| `touch-action` on the row | Finger 120 px right, 6 px down | Finger 200 px up | Finger 100 px right, 80 px up |
|---|---|---|---|
| `auto` | cancelled after 2 moves | page scrolls, cancelled | page scrolls, cancelled |
| `pan-y` | all 10 moves, `pointerup` | page scrolls, cancelled | all 10 moves, `pointerup`, no scroll |
| `manipulation` | cancelled after 2 moves | page scrolls, cancelled | page scrolls, cancelled |
| `none` | all 10 moves, `pointerup` | no scroll | all 10 moves, `pointerup` |

The first cell is the one that surprises people: nothing could scroll sideways, and the swipe was still cancelled. The number of moves before the cancel depends on how fast the finger goes. The diagonal is kept only because it is shallow: at 45 degrees or steeper, `pan-y` scrolled the page and cancelled.

For a horizontal swipe in a vertical list, use `touch-action: pan-y pinch-zoom`. It keeps scrolling, gives the sideways movement to your code and leaves pinch zoom working, which `pan-y` alone turns off on the rows. `none` also stops people scrolling from anywhere on the row.

A touch is captured by the element it started on, so moves keep arriving there after the finger leaves the row. A mouse is not: call `setPointerCapture` once the axis is yours, and treat `lostpointercapture` without an `up` as a cancel.

## The code

- [`step`](swipe-without-fighting-scroll.ts): one event in, state and decision out
- [`axisOf` and `releaseVelocity`](swipe-without-fighting-scroll.ts): the two measurements
- [`replay` and `naiveReplay`](swipe-without-fighting-scroll.ts): run a recorded gesture both ways
- [`gesture` and `GESTURES`](gestures.ts): the seven recordings

## Run it

```bash
npx tsx chapters/part-03/190-swipe-without-fighting-scroll/demo.ts
npx vitest run chapters/part-03/190-swipe-without-fighting-scroll
```

<!-- demo-output:start -->
```text
MODEL: a mail row 320 px wide that archives on a swipe; 7 recorded gestures
gesture                    person wanted  distance only  recogniser
-------------------------  -------------  -------------  ----------
long slow swipe            archived       archived       archived  
short quick flick          archived       kept           archived  
scroll with a thumb's arc  kept           archived       kept      
swipe, then back           kept           archived       kept      
flick, then hold still     kept           kept           kept      
browser takes over         kept           archived       kept      
tap with a wobble          kept           kept           kept      

RESULT: distance only archived 3 rows nobody asked for and missed 1 flick.
        the recogniser archived 0 unwanted rows and missed 0.
```
<!-- demo-output:end -->

## Trade-offs

A larger slop rejects more wobbles and makes the row feel late. A lower velocity threshold catches gentle flicks and more accidents. An action that destroys something should need more than a small flick, or should offer undo. CSS scroll snap can draw a swipeable row with no pointer code at all, and the browser then handles direction and momentum, but your code learns the result from the scroll position, not from a gesture.

A swipe is never the only way. [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) asks for a way to do the same thing with a single pointer and no dragging, such as a button in the row or in a menu. A keyboard and a screen reader need that button too.

**Model limits:** one pointer at a time and one action, the same to the left and to the right; no momentum, spring animation, pinch, right to left mirroring or browser back gestures from the screen edge. The thresholds are examples to tune on real devices.

## How it's done in production

- [Pointer Events Level 3](https://www.w3.org/TR/pointerevents3/): the event order, `pointercancel`, implicit capture for touch and `touch-action`
- [MDN: `touch-action`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action): which gestures the browser keeps
- [MDN: `setPointerCapture`](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture): keeping a drag on one element
- [WCAG 2.2: Pointer Gestures](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html): path-based gestures need another way

## Interview angle

1. Users say messages vanish while they scroll. What happened? *Hint:* A thumb scrolls in an arc, and the code only measured sideways distance. *Follow-up:* How would you reproduce it in a test?
2. Your swipe works with a mouse and not on a phone. Why? *Hint:* The browser claimed the touch for panning and sent `pointercancel`. *Follow-up:* Which `touch-action` value do you set, and how do you keep pinch zoom?
3. What do you do on `pointercancel`? *Hint:* The gesture did not finish, so put everything back. *Follow-up:* What can trigger it?
4. How do you tell a swipe from a scroll? *Hint:* Wait for a few pixels of movement, then commit to one axis. *Follow-up:* What about a diagonal?
5. How should a quick flick differ from a slow drag? *Hint:* One commits on speed at release, the other on distance. *Follow-up:* Over which samples do you measure speed?
6. Why not archive as soon as the threshold is crossed? *Hint:* The person cannot back out. *Follow-up:* What would you show while the threshold is crossed?
7. How does someone who cannot swipe archive a message? *Hint:* A button that does the same, reachable by pointer and keyboard. *Follow-up:* Where do you put it without crowding the row?
8. How do you test gestures? *Hint:* Recorded event lists against a pure function, then real touch input in a browser for `touch-action`. *Follow-up:* What can a unit test never tell you?

## Red flags

- Acting on `pointerdown`, or as soon as a threshold is crossed
- No handling of `pointercancel`
- `touch-action: none` on a whole scrolling list
- Separate mouse and touch code where pointer events would do
- Average speed over the whole gesture
- A swipe as the only way to delete

## Challenges

1. **`resist`**: given the drag distance `dx` and the `limit` in that direction, return how far the row should move: `dx` up to the limit, then a third of the rest, keeping the sign.
2. **`openRow`**: given the id of the open row, or `null`, and an event (`open`, `scroll`, `tap` on a row, `remove`), return which row is open afterwards. A scroll or a tap on another row closes it.

```bash
npx vitest run --config vitest.challenges.config.ts 190-swipe-without-fighting-scroll
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/190-swipe-without-fighting-scroll).

## Go further

- [Chapter 16](../16-drag-drop-reorder/) (drag and drop): a drag with a keyboard path beside it
- [Chapter 164](../164-scroll-anchoring/) (scroll anchoring): another place where your code and the browser both want the scroll position
