# 31 · React Concurrent Model

> Level: L4 · Part 7 · Builds on: 05, 29

> Transition vs urgent ordering; Suspense fallback timing. (No react package.)

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/31-react-concurrent-model/). Bug cases on this topic: [Suspense Boundary Granularity](https://frontendcasebook.com/suspense-boundary-granularity/).
<!-- casebook:end -->

## The problem

Some updates must feel instant, such as a click or a keystroke, while others, such as filtering a long list, can lag a little. A renderer that treats them equally makes the click wait behind the list. Concurrent rendering assigns priorities, lets urgent work run first and lets slow data show a fallback. The price is a new class of bug: renders can be interrupted, and external state can be read inconsistently.

## How it works

![Diagram: urgent, then transition, then fallback](diagram.svg)

`createScheduler(clock)` accepts `Update`s marked `urgent` or `transition`, each with a fake `workMs`, and `flush()` returns the commit order: an urgent update commits before a transition that was scheduled earlier. `createSuspense(clock)` models a resource with `read(key, delayMs)` that stays `pending` until it resolves, while `showingFallback` and `fallbackVisibleMs` report whether the fallback is on screen and for how long. In the demo an urgent click commits before the earlier transition list, and a 100 ms resource shows its fallback for 100 ms.

The third comparison adds interruption. `typing` produces 200 words, 1187 keys about 180 ms apart with a pause after each word, typed into a filter whose list takes 120 ms to render. With a plain `setState` on every key the input and the list render together, so each character waited for the list: 144 ms p75, and the slow keys queued behind each other. Debouncing for 300 ms kept typing at 2 ms but showed results 420 ms after the last key, and a render that started during a slow gap still blocked the next key. Updating the list in `startTransition` let React render it in 5 ms slices and drop the render whenever a key arrived: input stayed at 2 ms p75 and results came 123 ms after the last key. The price was 106.5 s of render work for queries that were already replaced, close to the 118.4 s the synchronous version spent. Memoizing the rows so the render took 30 ms brought results to 32 ms and the thrown-away work to 29.6 s.

## The code

- [`createScheduler`](react-concurrent-model.ts), [`createSuspense`](react-concurrent-model.ts)

## Run it

```bash
npx tsx chapters/part-07/31-react-concurrent-model/demo.ts
npx vitest run 31-react-concurrent-model
```

<!-- demo-output:start -->
```text
SIMULATION: urgent vs transition ordering; Suspense fallback timing
[1/3] Commit order
step  id
----  ---------------
1     urgent-click
2     transition-list
[2/3] Suspense
moment    status/fallback  fallbackMs
--------  ---------------  ----------
t=0 read  pending          0
t=50      pending          50
t=100     ready            100
[3/3] Typing 200 words (1187 keys) into a filter over a heavy list
list update                                       input delay p75 ms  results after the last key ms  render work for replaced queries s
------------------------------------------------  ------------------  -----------------------------  ----------------------------------
setState on every key, 120 ms list render         144                 141                            118.4
debounce 300 ms, then a 120 ms render             2                   420                            16.6
list update in startTransition, 120 ms render     2                   123                            106.5
startTransition with memoized rows, 30 ms render  2                   32                             29.6

RESULT: commit order: urgent-click → transition-list; fallback visible 100ms.
        startTransition yields to urgent clicks; Suspense times the fallback.
        1187 keys: setState held input 144 ms p75; debounce showed results 420 ms after the last key; a transition 123 ms with input at 2 ms but 106.5 s of render work for replaced queries; memoized rows 32 ms and 29.6 s.
```
<!-- demo-output:end -->

## Trade-offs

Transitions keep input responsive by deferring non-urgent renders, but they add latency to the deferred result and do not shorten a slow event handler or a network wait. Suspense lets you declare loading boundaries instead of threading flags, yet nested boundaries that fetch in sequence recreate the waterfall from chapter 07. External stores read during an interruptible render can tear, so they need a subscription API that reads a consistent snapshot.

A transition keeps input responsive; it does not make the render cheaper, and it spends CPU on work it throws away. Make the render cheaper first, then let the transition keep what remains out of the way of the keyboard.

**Model limits:** two priorities and a resource that resolves after a fixed delay; it omits lanes, entangled transitions, streaming server rendering and React's 300 ms throttle on revealing suspended content, which would keep this 100 ms fallback up for about 300 ms. The typing comparison gives every render the same cost, slices render work in fixed 5 ms steps and leaves out the commit and paint that follow each render.

## How it's done in production

- React [`useTransition`](https://react.dev/reference/react/useTransition): marking an update as non-urgent and showing pending state
- React [`Suspense`](https://react.dev/reference/react/Suspense): loading boundaries and what they reveal together
- React [`startTransition`](https://react.dev/reference/react/startTransition): the same priority split outside a component
- React [`useSyncExternalStore`](https://react.dev/reference/react/useSyncExternalStore): consistent reads from stores, the tearing fix
- React [v18 release notes](https://react.dev/blog/2022/03/29/react-v18): the release post that introduced concurrent features

## Interview angle

1. When do you use `startTransition` instead of a plain `setState`? *Hint:* For non-urgent updates such as filtering a big list: input delay fell from 144 ms p75 to 2 ms because the list render yields to each key. *Follow-up:* What does the user see while the transition is pending?
2. How does a transition compare with debouncing? *Hint:* Both kept typing at 2 ms p75, but debounce showed results 420 ms after the last key and the transition 123 ms. *Follow-up:* When would you still debounce?
3. What does a transition cost? *Hint:* Interrupted renders are thrown away: 106.5 s of render work went to queries already replaced. *Follow-up:* Why does that matter on a phone?
4. When does concurrent rendering not help? *Hint:* When the cost is a slow event handler, the network or a heavy commit, since only render work can be split and interrupted. *Follow-up:* What would you optimise instead?
5. Why make the render cheaper before reaching for a transition? *Hint:* Memoized rows cut the render to 30 ms: results in 32 ms and thrown-away work down to 29.6 s. *Follow-up:* Which profiler view shows the render cost per row?
6. What does `useDeferredValue` do, and how does it differ from a transition? *Hint:* It lets a value lag behind the urgent one without a separate state update; a transition wraps an update you control. *Follow-up:* Which would you use for a value that comes from props?
7. What is tearing, and how do you avoid it? *Hint:* Parts of the UI show different values of the same external state during an interrupted render; read stores through `useSyncExternalStore` (challenge 1 detects it). *Follow-up:* Why can a plain module variable tear?
8. How do Suspense waterfalls relate to chapter 07? *Hint:* A component that fetches only when it renders delays every Suspense boundary below it; start the fetches early and in parallel (challenge 2 compares both). *Follow-up:* Where do you start the fetch?

## Red flags

- Wrapping an urgent update, such as a text input's own value, in a transition
- Expecting transitions to speed up a slow event handler or a slow network
- Nesting Suspense boundaries that fetch one after another and recreate a waterfall
- Reading mutable external state during render instead of using a store built for concurrent rendering

## Challenges

1. **`createTearingProbe`**: `write(key, value, lane)` per lane, and `torn(key)` reports when lanes disagree about a value.
2. **`measureSuspenseGraph`**: time a graph of Suspense reads run `sequential` or `parallel`, so parallel finishes sooner.

```bash
npx vitest run --config vitest.challenges.config.ts 31-react-concurrent-model
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-07/31-react-concurrent-model).

## Go further

- [Chapter 29](../29-react-reconciliation-model/) (reconciliation model): what a render and a commit are
- [Chapter 07](../../part-02/07-request-waterfalls/) (request waterfalls): the cost of sequential Suspense reads
- [Chapter 26](../../part-06/26-ssr-hydration/) (SSR and hydration): Suspense with streaming and selective hydration
- [Chapter 05](../../part-01/05-long-tasks-and-yield/) (long tasks and yield): the cooperative scheduling idea underneath
