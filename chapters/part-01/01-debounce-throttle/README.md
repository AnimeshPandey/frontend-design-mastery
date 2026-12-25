# 01 · Debounce & Throttle

> Level: L3 · Part 1 · Builds on: none

> Collapse or sample high-frequency events so a search box does not hit your API once per keystroke.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/01-debounce-throttle/). Bug cases on this topic: [rAF Throttle for Scroll Handlers](https://frontendcasebook.com/raf-throttle-scroll/), [Debounce vs Throttle in Search](https://frontendcasebook.com/debounce-vs-throttle-search/), [The 400ms Rule: Doherty Threshold](https://frontendcasebook.com/doherty-threshold-input-latency/).
<!-- casebook:end -->

## The problem

A global search box fires `input` on every keystroke that changes its value. A fast typist at 120 words a minute, counting five characters a word, makes about 10 of those a second. Without control, each event becomes a network request: noisy, expensive, and racy. You need a gate that either **waits for a pause** (debounce) or **samples at most once per interval** (throttle).

## How it works

![Diagram: events, then debounce, then 1 fetch](diagram.svg)

**Debounce.** Restart a timer on every call. When the timer finally fires after `waitMs` of quiet, invoke with the **last** arguments. Perfect for search-as-you-type.

**Throttle.** Guarantee a maximum call rate. With `leading: true`, the first call in a window runs immediately; `trailing: true` catches the last call and runs it at the end of the window. Perfect for scroll/resize handlers.

Both take an injectable `clock` so demos and tests are deterministic.

**Autosave.** The third comparison asks what happens when the same tools guard a draft instead of a search box. `typing` builds five minutes of human typing (932 keys, with a pause before about 6% of them), and `autosave` crashes the tab every 100 ms of the session to count the keys typed since the last save. Saving on every keystroke sent 932 requests and lost nothing. Debounce 1 s sent 58 but lost up to 55 keys, because it only saves when the person pauses; debounce 3 s sent 19 and lost up to 181. Throttle 5 s sent 61 and never lost more than 28, because it saves during typing too. That is the case for debounce with a `maxWait` (challenge 1): quiet-time saves plus a ceiling on how much work can be lost.

## The code

- [`debounce`](debounce-throttle.ts): stores last args, resets timer, `cancel` / `flush`
- [`throttle`](debounce-throttle.ts): tracks `lastInvokeAt`, optional leading/trailing edges

## Run it

```bash
npx tsx chapters/part-01/01-debounce-throttle/demo.ts
npx vitest run 01-debounce-throttle
```

<!-- demo-output:start -->
```text
SIMULATION: 200 key events, one every 10 ms for 2 s (search box)
[1/3] Same keystream through three handlers
handler          calls
---------------  -----
raw (every key)  200
debounce 300 ms  1
throttle 100 ms  21
[2/3] What changed
  Debounce waited for a 300 ms pause; only the quiet end fired.
  Throttle allowed about one call per 100 ms across the burst.
[3/3] Autosaving a 5-minute draft: requests against keys lost if the tab crashes
autosave                            saves  keys lost at a crash (mean)  keys lost at a crash (worst)
----------------------------------  -----  ---------------------------  ----------------------------
save on every keystroke             932    0                            0
debounce 1 s                        58     11.4                         55
debounce 3 s                        19     45                           181
throttle 5 s, leading and trailing  61     7.6                          28

RESULT: raw 200 calls; debounce 300 ms → 1; throttle 100 ms → 21.
        Same 200 key events. Debounce collapses the burst; throttle samples it.
        autosaving 932 keys: every keystroke 932 saves; debounce 1 s 58 saves but up to 55 keys lost; debounce 3 s 19 and 181; throttle 5 s 61 saves and never more than 28.
```
<!-- demo-output:end -->

**Experiment:** Change debounce wait from 300 to 100 in `demo.ts`. Guess the new call count, then re-run.

## Trade-offs

| | Debounce | Throttle |
|---|---|---|
| Feel | Waits until you pause | Keeps updating during the burst |
| Risk | Feels laggy if `waitMs` is large | Can still flood if `waitMs` is tiny |
| Bad fit | One-shot buttons (pay, submit) | Typeahead where only the final query matters |

For autosave, debounce alone has no upper bound on unsaved work: someone who types without a long pause never saves. Pick the wait from how much work you can afford to lose, then cap it with throttle or `maxWait`, and save on `visibilitychange` to hidden as well, since that is the last event a closing mobile tab reliably fires.

**Model limits:** the clock is injected and calls arrive at scripted times, so there is no timer clamping, background-tab throttling or event-loop delay, and the wrapped function's own run time is ignored; typing gaps and pause rates are assumptions, a save succeeds instantly, and a crash loses exactly the keys typed since the last save.

## How it's done in production

- Lodash [`debounce` / `throttle`](https://lodash.com/docs/): same leading/trailing ideas
- MDN [`input` event](https://developer.mozilla.org/en-US/docs/Web/API/Element/input_event): fires as the user edits a text field, unlike `change`, which waits until the value is committed
- web.dev [Debounce your input handlers](https://web.dev/articles/debounce-your-input-handlers): store the scroll value in the handler and make visual changes in the next `requestAnimationFrame` callback
- Algolia [Select a debounce delay](https://www.algolia.com/doc/ui-libraries/autocomplete/guides/debouncing-sources#select-a-debounce-delay): prefers 200 ms for search-as-you-type and says delays over 300 ms start to hurt
- MDN [`scroll` event](https://developer.mozilla.org/en-US/docs/Web/API/Document/scroll_event): can fire at a high rate, the classic throttle target; it already fires at most once per frame, so throttle it with `setTimeout`, not `requestAnimationFrame`
- MDN [`setTimeout`](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout): the timer both helpers are built on, and why it can fire later than asked

## Interview angle

1. When do you choose debounce over throttle for a search box? *Hint:* For 200 key events in 2 s, debounce 300 ms made 1 call and throttle 100 ms made 21; only the final query matters for search. *Follow-up:* What changes for a scroll-driven progress bar?
2. How do you test debounce without waiting in real time? *Hint:* Inject a clock, call the debounced function, advance the fake clock past the wait and assert exactly one call with the last arguments. *Follow-up:* How do you prove no call fires one millisecond before the wait ends?
3. Why is debouncing a Pay button dangerous? *Hint:* Debounce delays and collapses clicks, so the button feels dead and a click can be lost; payments need an immediate submit with an idempotency key. *Follow-up:* How do you stop a double charge without debounce?
4. What does trailing-edge throttle buy you? *Hint:* The last value in a burst is always delivered, so the UI ends in the right state; throttle 100 ms still made 21 calls, the last one with the final value. *Follow-up:* What bug appears with trailing switched off?
5. How would you autosave a long form? *Hint:* Debounce 1 s made 58 saves in 5 minutes but could lose 55 keys at a crash; throttle 5 s made 61 and never lost more than 28; combine them with `maxWait`. *Follow-up:* Which browser event should also trigger a save before a mobile tab is killed?
6. Why can a longer debounce lose more work, not just save fewer times? *Hint:* It only saves after a pause that long: debounce 3 s made 19 saves and could lose 181 keys. *Follow-up:* How would you choose the wait from how much loss is acceptable?
7. Where should debounce live: in the input component or in the API client? *Hint:* Debounce user intent where it happens and keep the API client free of timing, so other callers are not delayed. *Follow-up:* Where would you put it for a search hook shared by three screens?
8. How does debounce work with AbortController in a typeahead? *Hint:* Debounce limits how often requests start; abort cancels the previous request so only the latest response can paint. *Follow-up:* If you could keep only one, which fixes stale results?

## Red flags

- Debouncing checkout / destructive actions
- Throttling without trailing when the final value matters
- Using real `Date.now` in unit tests
- Fetching on every keypress with no gate

## Challenges

1. **`debounce` with `maxWait`**: pass `{ maxWait }` as the fourth argument so a call fires at least every `maxWait` ms even if events never pause.
2. **`debounce` with `immediate`**: pass `{ immediate: true }` to fire on the first call, then require a quiet period before the next.

```bash
npx vitest run --config vitest.challenges.config.ts 01-debounce-throttle
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-01/01-debounce-throttle).

## Go further

- Underscore/Lodash source for edge-case matrices
- [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/window/requestAnimationFrame) as a throttle aligned to frames
- [Chapter 13](../../part-03/13-typeahead/) (typeahead) composes this with abort + cache
