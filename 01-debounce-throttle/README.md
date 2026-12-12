# 01 · Debounce & Throttle

> Level: L3 · Part 1 · Builds on: none

> Collapse or sample high-frequency events so a search box does not hit your API once per keystroke.

## The problem

A global search box fires `input` on every key. A fast typist produces ~10 events per second. Without control, each event becomes a network request: noisy, expensive, and racy. You need a gate that either **waits for a pause** (debounce) or **samples at most once per interval** (throttle).

## How it works

![Diagram](../assets/01-debounce-throttle.svg)

**Debounce.** Restart a timer on every call. When the timer finally fires after `waitMs` of quiet, invoke with the **last** arguments. Perfect for search-as-you-type.

**Throttle.** Guarantee a maximum call rate. With `leading: true`, the first call in a window runs immediately; `trailing: true` catches the last call near the end of the window. Perfect for scroll/resize handlers.

Both take an injectable `clock` so demos and tests are deterministic.

## The code

- [`debounce`](debounce-throttle.ts): stores last args, resets timer, `cancel` / `flush`
- [`throttle`](debounce-throttle.ts): tracks `lastInvokeAt`, optional leading/trailing edges

## Run it

```bash
npx tsx 01-debounce-throttle/demo.ts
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
[3/3] What the numbers mean
  Without control you would hit the network 200 times for one query.

RESULT: raw 200 calls; debounce 300 ms → 1; throttle 100 ms → 21.
        Same 200 key events. Debounce collapses the burst; throttle samples it.
```
<!-- demo-output:end -->

**Experiment:** Change debounce wait from 300 to 100 in `demo.ts`. Guess the new call count, then re-run.

## Trade-offs

| | Debounce | Throttle |
|---|---|---|
| Feel | Waits until you pause | Keeps updating during the burst |
| Risk | Feels laggy if `waitMs` is large | Can still flood if `waitMs` is tiny |
| Bad fit | One-shot buttons (pay, submit) | Typeahead where only the final query matters |

**Model limits:** the clock is injected and calls arrive at scripted times, so there is no timer clamping, background-tab throttling or event-loop delay, and the wrapped function's own run time is ignored.

## How it's done in production

- Lodash [`debounce` / `throttle`](https://lodash.com/docs/): same leading/trailing ideas
- MDN [Retrieving and buffering](https://developer.mozilla.org/en-US/docs/Web/API/Element/input_event) patterns for `input`
- Chrome teams often throttle scroll handlers to rAF; search boxes debounce 150-300 ms
- MDN [`scroll` event](https://developer.mozilla.org/en-US/docs/Web/API/Document/scroll_event): fires faster than frames, the classic throttle target
- MDN [`setTimeout`](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout): the timer both helpers are built on, and why it needs a clock you can fake

## Interview angle

1. When do you choose debounce over throttle for a search box? *Hint:* Debounce waits for a pause, so only the final query reaches the network; throttle would still send mid-word queries. *Follow-up:* What changes for a scroll-driven progress bar?
2. How do you test debounce with a fake clock? *Hint:* Inject a Clock, call the debounced function, advance the fake clock past waitMs and assert exactly one call with the last arguments. *Follow-up:* How do you prove no call fires before waitMs has elapsed?
3. Why is debouncing a Pay button dangerous? *Hint:* Debounce delays and collapses clicks, so a payment can feel dead or lose a click; payments need an immediate, idempotent submit. *Follow-up:* How do you prevent a double charge without relying on debounce?
4. What does trailing-edge throttle buy you? *Hint:* It guarantees the last value in a burst is delivered, so the UI ends in the correct final state. *Follow-up:* What bug appears if you throttle with trailing switched off?
5. Where should debounce live: in the component or in the API client? *Hint:* Debounce user intent in the input component and keep the API client free of timing, so other callers are not silently delayed. *Follow-up:* Where would you put it for a search hook shared by three screens?
6. How do you cancel a pending debounced call on navigation? *Hint:* Expose cancel() and call it from the teardown path so a timer cannot fire against an unmounted view. *Follow-up:* What leaks if you forget to cancel on a route change?
7. When does adding `maxWait` to a debounce actually matter? *Hint:* Plain debounce can starve forever during continuous input; maxWait forces a call at least every N milliseconds. *Follow-up:* Name a UI where starvation hurts, such as autosave while typing.
8. How does debounce compose with AbortController for typeahead? *Hint:* Debounce limits how often requests start, while abort cancels the previous in-flight one so only the latest response can paint. *Follow-up:* If you could keep only one of the two, which fixes stale results?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/01-debounce-throttle).

## Go further

- Underscore/Lodash source for edge-case matrices
- [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/window/requestAnimationFrame) as a throttle aligned to frames
- [Chapter 13](../13-typeahead/) (typeahead) composes this with abort + cache
