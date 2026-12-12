# 30 · React Keys, Lists & Effects

> Level: L3 · Part 7 · Builds on: 29

> Index keys swap state; effect cleanup. (No react package.)

## The problem

A list of rows with local state, such as a draft input in each row, breaks when the list reorders and rows are keyed by index: the draft stays in its position while the data moves, so one row shows another row's text. Effects have a similar lifecycle trap, because subscribing without returning a cleanup leaves a listener behind on every run. Both bugs are invisible in a happy-path demo and appear in production as odd state and slow leaks.

## How it works

![Diagram](../assets/30-react-keys-lists-effects.svg)

`reconcileList(prev, next, prevSlotState, mode)` carries each slot's local state forward either by index (`index`) or by row id (`stable`) and counts `swaps`, the rows whose state landed on a different row after the reorder. `createEffectModel` runs an effect whose cleanup removes its listener, while `createLeakyEffectModel` omits the cleanup, so listeners accumulate across runs and survive unmount. In the demo, index keys give 2 swaps and stable ids give 0, and five effect runs leave 5 listeners that never clear in the leaky model but drop to 0 after unmount with cleanup.

## The code

- [`reconcileList`](react-keys-lists-effects.ts), [`createEffectModel`](react-keys-lists-effects.ts)

## Run it

```bash
npx tsx 30-react-keys-lists-effects/demo.ts
npx vitest run 30-react-keys-lists-effects
```

<!-- demo-output:start -->
```text
SIMULATION: index keys swap state; effect cleanup vs leak
[1/3] List identity
mode        swaps  rowA state
----------  -----  ----------
index keys  2      draft-c   
stable ids  0      draft-a   
[2/3] Effects
effect              listeners after 5 runs  after unmount
------------------  ----------------------  -------------
leaky (no cleanup)  5                       5            
cleanup model       5                       0            
[3/3] What the numbers mean
  Index keys attach local state to positions; stable ids follow rows.

RESULT: index swaps 2; stable swaps 0; leak listeners 5; clean after unmount 0.
        Bad keys swap drafts; missing effect cleanup grows listeners.
```
<!-- demo-output:end -->

## Trade-offs

Stable ids cost you an identifier per item, which is usually already there, and they make reorders cheap and state follow the row. Index keys are acceptable only for static lists that never reorder or filter. Effect cleanup is cheap to write but easy to forget, so lint rules and Strict Mode's double invoke exist to expose missing ones. A dependency array that omits a value gives stale closures, and one that includes an unstable object re-runs the effect on every render.

**Model limits:** index versus id keys on one list and an effect with or without cleanup; it omits Strict Mode's double effects, dependency arrays and keyed fragments.

## How it's done in production

- React [Rendering lists](https://react.dev/learn/rendering-lists): where keys come from and the rules for them
- React [Synchronizing with effects](https://react.dev/learn/synchronizing-with-effects): setup, cleanup and dependencies
- React [`StrictMode`](https://react.dev/reference/react/StrictMode): why effects run twice in development
- React [You might not need an effect](https://react.dev/learn/you-might-not-need-an-effect): when to remove the effect instead of fixing it

## Interview angle

1. Why are index keys dangerous in a list that can reorder? *Hint:* State attaches to position, so reordering or inserting moves local state onto the wrong row, which the demo shows as 2 swaps. *Follow-up:* When is an index key actually safe?
2. How do you choose stable ids when the data has none? *Hint:* Use a server id, or generate one when the item is created and keep it with the item, never at render time. *Follow-up:* What breaks if the id changes after an edit?
3. What are the rules for effect cleanup? *Hint:* Every setup that subscribes, schedules or fetches must return a cleanup that undoes it, so unmount and re-run leave nothing behind. *Follow-up:* How do you test that cleanup actually ran?
4. Why does Strict Mode run effects twice in development? *Hint:* It mounts, unmounts and mounts again to expose effects that are not symmetric, such as a missing cleanup. *Follow-up:* What does the double invoke not catch?
5. What are the common pitfalls of the dependency array? *Hint:* Omitting a value gives a stale closure, while an unstable object or function dependency re-runs the effect on every render. *Follow-up:* How do you avoid the dependency instead of silencing the lint?
6. How do layout effects differ from passive effects? *Hint:* Layout effects run synchronously after DOM mutation and before paint, and passive effects run after paint. *Follow-up:* When would you reach for a layout effect?
7. How do keys behave in a virtualized list (chapter 11)? *Hint:* Rows unmount and mount while scrolling, so a stable key keeps the right state with the right item. *Follow-up:* Where should per-row state live then?
8. How do you measure listener growth from a leaky effect (chapter 19)? *Hint:* Count live listeners across repeated mounts and unmounts, as the demo does: 5 leaked versus 0 after cleanup. *Follow-up:* Why is a count a better assertion than a heap size?

## Red flags

- Using the array index as a key in a list that can reorder, filter or insert
- Subscribing or adding listeners in an effect without returning a cleanup
- Silencing the exhaustive-deps lint rule instead of fixing the dependency
- Generating keys with Math.random on every render, which remounts every row

## Challenges

1. **`checkExhaustiveDeps`**: given the values the body reads and the dependency array, report the missing ones.
2. **`createPhaseModel`**: `scheduleLayout` and `scheduleEffect`, with `flush()` running layout work before effects.

```bash
npx vitest run --config vitest.challenges.config.ts 30-react-keys-lists-effects
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/30-react-keys-lists-effects).

## Go further

- [Chapter 29](../29-react-reconciliation-model/) (reconciliation model): how keys feed the diff
- [Chapter 19](../19-memory-leaks/) (memory leaks): the same listener growth measured as retained listeners
- [Chapter 11](../11-virtualized-list/) (virtualized list): keys when rows mount and unmount as you scroll
- [Chapter 08](../08-abort-races-and-stale/) (abort and stale): effects that fetch need cleanup too
