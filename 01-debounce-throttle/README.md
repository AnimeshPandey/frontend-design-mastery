# 01 · Debounce & Throttle

> Collapse or sample high-frequency events so a search box does not hit your API once per keystroke.

## The problem

A global search box fires `input` on every key. A fast typist produces ~10 events per second. Without control, each event becomes a network request: noisy, expensive, and racy. You need a gate that either **waits for a pause** (debounce) or **samples at most once per interval** (throttle).

## How it works

![Diagram](../assets/01-debounce-throttle.svg)

**Debounce.** Restart a timer on every call. When the timer finally fires after `waitMs` of quiet, invoke with the **last** arguments. Perfect for search-as-you-type.

**Throttle.** Guarantee a maximum call rate. With `leading: true`, the first call in a window runs immediately; `trailing: true` catches the last call near the end of the window. Perfect for scroll/resize handlers.

Both take an injectable `clock` so demos and tests are deterministic.

## The code

- [`debounce`](debounce-throttle.ts) — stores last args, resets timer, `cancel` / `flush`
- [`throttle`](debounce-throttle.ts) — tracks `lastInvokeAt`, optional leading/trailing edges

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

## How it's done in production

- Lodash [`debounce` / `throttle`](https://lodash.com/docs/) — same leading/trailing ideas
- MDN [Retrieving and buffering](https://developer.mozilla.org/en-US/docs/Web/API/Element/input_event) patterns for `input`
- Chrome teams often throttle scroll handlers to rAF; search boxes debounce 150–300 ms

## Interview angle

1. When do you choose debounce over throttle for a search box? *Follow-up:* scroll progress bar?
2. How do you test debounce with a fake clock?
3. Why is debouncing a Pay button dangerous?
4. What does trailing-edge throttle buy you?
5. Where should debounce live — component or API client?
6. How do you cancel a pending debounced call on navigation?
7. Compare `maxWait` to plain debounce.
8. How does debounce compose with AbortController for typeahead?

## Red flags

- Debouncing checkout / destructive actions
- Throttling without trailing when the final value matters
- Using real `Date.now` in unit tests
- Fetching on every keypress with no gate

## Challenges

1. **maxWait** — fire at least every `maxWait` ms even if events never pause.
2. **immediate debounce** — leading-edge: fire on first call, then quiet-period before the next.

```bash
npx vitest run --config vitest.challenges.config.ts 01-debounce-throttle
```

## Go further

- Underscore/Lodash source for edge-case matrices
- [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/window/requestAnimationFrame) as a throttle aligned to frames
- Chapter 13 (typeahead) composes this with abort + cache
