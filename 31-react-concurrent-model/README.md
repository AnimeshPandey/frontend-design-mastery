# 31 · React Concurrent Model

> Level: L4 · Part 7 · Builds on: 05, 29

> Transition vs urgent ordering; Suspense fallback timing. (No react package.)

## The problem

Some updates must feel instant, such as a click or a keystroke, while others, such as filtering a long list, can lag a little. A renderer that treats them equally makes the click wait behind the list. Concurrent rendering assigns priorities, lets urgent work run first and lets slow data show a fallback. The price is a new class of bug: renders can be interrupted, and external state can be read inconsistently.

## How it works

![Diagram](../assets/31-react-concurrent-model.svg)

`createScheduler(clock)` accepts `Update`s marked `urgent` or `transition`, each with a fake `workMs`, and `flush()` returns the commit order: an urgent update commits before a transition that was scheduled earlier. `createSuspense(clock)` models a resource with `read(key, delayMs)` that stays `pending` until it resolves, while `showingFallback` and `fallbackVisibleMs` report how long the fallback was on screen. In the demo an urgent click commits before the earlier transition list, and a 100 ms resource shows its fallback for 100 ms.

## The code

- [`createScheduler`](react-concurrent-model.ts), [`createSuspense`](react-concurrent-model.ts)

## Run it

```bash
npx tsx 31-react-concurrent-model/demo.ts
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
[3/3] What the numbers mean
  Urgent updates preempt transitions; Suspense shows fallback for the delay.

RESULT: commit order: urgent-click → transition-list; fallback visible 100ms.
        startTransition yields to urgent clicks; Suspense times the fallback.
```
<!-- demo-output:end -->

## Trade-offs

Transitions keep input responsive by deferring non-urgent renders, but they add latency to the deferred result and do nothing when the real cost is a slow event handler or a network wait. Suspense lets you declare loading boundaries instead of threading flags, yet nested boundaries that fetch in sequence recreate the waterfall from chapter 07. External stores read during an interruptible render can tear, so they need a subscription API that reads a consistent snapshot.

**Model limits:** two priorities and a resource that resolves after a fixed delay; it omits interrupting and restarting render work, lanes, entangled transitions and streaming server rendering.

## How it's done in production

- React [`useTransition`](https://react.dev/reference/react/useTransition): marking an update as non-urgent and showing pending state
- React [`Suspense`](https://react.dev/reference/react/Suspense): loading boundaries and what they reveal together
- React [`startTransition`](https://react.dev/reference/react/startTransition): the same priority split outside a component
- React [`useSyncExternalStore`](https://react.dev/reference/react/useSyncExternalStore): consistent reads from stores, the tearing fix
- React [v18 release notes](https://react.dev/blog/2022/03/29/react-v18): the original explanation of concurrent features

## Interview angle

1. When do you use startTransition instead of setState? *Hint:* Use a transition for non-urgent updates such as filtering a big list, so an urgent update like typing commits first. *Follow-up:* What does the user see in between?
2. How do Suspense waterfalls relate to chapter 07? *Hint:* Sibling boundaries that suspend in sequence delay each other, so start fetches early and render in parallel to avoid a waterfall. *Follow-up:* Where do you start the fetch to avoid it?
3. How do hydration and Suspense interact (chapter 26)? *Hint:* Suspense boundaries let the server stream and the client hydrate parts independently, so interactive regions can wake before slow ones. *Follow-up:* What if a boundary has not hydrated when it is clicked?
4. When does concurrent rendering not help? *Hint:* When the cost is a slow handler, the network or a layout-heavy commit, since only render work can be deferred. *Follow-up:* What would you optimise instead?
5. What is the intuition behind lanes and priorities? *Hint:* Updates carry a priority, the scheduler picks the highest-priority pending lane, and lower lanes wait or restart. *Follow-up:* What happens to a transition when an urgent update arrives?
6. What is tearing, and how do you avoid it? *Hint:* Different parts of the UI show different values for the same external state during an interrupted render; use a store with a consistent snapshot API. *Follow-up:* Which API does React provide for external stores?
7. What does useDeferredValue do, and how does it differ from a transition? *Hint:* useDeferredValue lets a value lag behind the urgent one without a manual state update, while a transition wraps an update you control. *Follow-up:* When would you choose the deferred value?
8. How do you measure INP while transitions are running? *Hint:* Profile interactions during transitions and check that input delay stays low and the deferred render does not block the next input. *Follow-up:* Which trace track shows the interrupted render?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/31-react-concurrent-model).

## Go further

- [Chapter 29](../29-react-reconciliation-model/) (reconciliation model): what a render and a commit are
- [Chapter 07](../07-request-waterfalls/) (request waterfalls): the cost of sequential Suspense reads
- [Chapter 26](../26-ssr-hydration/) (SSR and hydration): Suspense with streaming and selective hydration
- [Chapter 05](../05-long-tasks-and-yield/) (long tasks and yield): the cooperative scheduling idea underneath
