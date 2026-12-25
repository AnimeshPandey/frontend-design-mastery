# 30 · React Keys, Lists & Effects

> Level: L3 · Part 7 · Builds on: 29

> Index keys swap state; effect cleanup. (No react package.)

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/30-react-keys-lists-effects/). Bug cases on this topic: [Closures and Stale State in Handlers](https://frontendcasebook.com/closure-stale-state/), [Keys Are Identity, Not Index](https://frontendcasebook.com/key-prop-identity/), [Portals and the Missing Layer](https://frontendcasebook.com/portal-modal-layer/), [Why useEffect Ran Twice (Strict Mode)](https://frontendcasebook.com/use-effect-runs-twice/).
<!-- casebook:end -->

## The problem

A list of rows with local state, such as a draft input in each row, breaks when the list reorders and rows are keyed by index: the draft stays in its position while the data moves, so one row shows another row's text. Effects have a similar lifecycle trap, because subscribing without returning a cleanup leaves a listener behind on every run. Both bugs are invisible in a happy-path demo and appear in production as odd state and slow leaks.

## How it works

![Diagram: keys, then effects, then cleanup](diagram.svg)

`reconcileList(prev, next, prevSlotState, mode)` carries each slot's local state forward either by index (`index`) or by row id (`stable`) and counts `swaps`, the rows whose state landed on a different row after the reorder. `createEffectModel` runs an effect whose cleanup removes its listener, while `createLeakyEffectModel` omits the cleanup, so listeners accumulate across runs and survive unmount. In the demo, index keys give 2 swaps and stable ids give 0, and five effect runs leave 5 listeners that never clear in the leaky model, while the cleanup model holds 1 and drops to 0 after unmount.

The third comparison follows a chat room effect that connects to the room on screen. `chatSession` produces 2000 renders, one per keystroke in the message box, with 53 room switches among 20 rooms and occasional messages in every room (61 for the room on screen at the time). With an `options` object built during render as the dependency, the effect saw a new object every render and opened 2000 connections, one per keystroke. With `[]` it connected once and never followed the user: 56 messages from the first room appeared in other rooms and 60 of the 61 messages for the room on screen never arrived. With `[roomId]` and no cleanup it connected on each switch but closed nothing, leaving 54 sockets open and 1547 message copies shown in the wrong room or as repeats, since one message can arrive on several open sockets. With `[roomId]` and a cleanup that disconnects, it opened 54 connections, one each time a room came on screen, and showed every message once in the right room.

## The code

- [`reconcileList`](react-keys-lists-effects.ts), [`createEffectModel`](react-keys-lists-effects.ts)

## Run it

```bash
npx tsx chapters/part-07/30-react-keys-lists-effects/demo.ts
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
cleanup model       1                       0
[3/3] A chat room effect over 2000 renders and 53 room switches (61 messages for the room on screen)
effect dependencies                       connections opened  sockets open at the end  messages shown in the wrong room or twice  messages missed
----------------------------------------  ------------------  -----------------------  -----------------------------------------  ---------------
[options], an object built during render  2000                1                        0                                          0
[] so it connects once                    1                   1                        56                                         60
[roomId] without cleanup                  54                  54                       1547                                       0
[roomId] with cleanup                     54                  1                        0                                          0

RESULT: index swaps 2; stable swaps 0; leak listeners 5; clean after unmount 0.
        Bad keys swap drafts; missing effect cleanup grows listeners.
        53 room switches: an object dependency opened 2000 connections; [] missed 60 of 61 messages; [roomId] without cleanup left 54 sockets and 1547 misplaced messages; with cleanup 54 connections and none misplaced.
```
<!-- demo-output:end -->

## Trade-offs

Stable ids cost you an identifier per item, which is usually already there, and they make reorders cheap and state follow the row. Index keys are acceptable only for static lists that never insert, delete or reorder items. Effect cleanup is cheap to write but easy to forget, so Strict Mode's double invoke exists to expose missing ones; the lint rules check dependencies, not cleanup. A dependency array that omits a value gives stale closures, and one that includes an unstable object re-runs the effect on every render.

The dependency array says when an effect is out of date, and the cleanup says how to undo it; both have to be right. Depend on the primitive values the effect uses (build the options object inside the effect), and pair every connect with a disconnect.

**Model limits:** index versus id keys on one list and an effect with or without cleanup; it omits Strict Mode's double effects and keyed fragments. The chat comparison treats connecting as instant, so it counts no messages lost while reconnecting on every render, and it runs one effect per render with no batching.

## How it's done in production

- React [Rendering lists](https://react.dev/learn/rendering-lists): where keys come from and the rules for them
- React [Synchronizing with effects](https://react.dev/learn/synchronizing-with-effects): setup, cleanup and dependencies
- React [`StrictMode`](https://react.dev/reference/react/StrictMode): why effects run twice in development
- React [You might not need an effect](https://react.dev/learn/you-might-not-need-an-effect): when to remove the effect instead of fixing it

## Interview angle

1. Why are index keys dangerous in a list that can reorder? *Hint:* State attaches to position, so reordering moves local state onto the wrong row: 2 swaps with index keys, 0 with stable ids. *Follow-up:* When is an index key safe?
2. How do you choose stable ids when the data has none? *Hint:* Use the server id, or generate one when the item is created and keep it with the item, never at render time. *Follow-up:* What breaks if the id changes after an edit?
3. What are the rules for effect cleanup? *Hint:* Every setup that subscribes, schedules or fetches returns a cleanup that undoes it: without one, 5 runs left 5 listeners after unmount. *Follow-up:* How do you test that cleanup ran?
4. What goes wrong when an effect depends on an object built during render? *Hint:* The object is new every render, so the effect re-runs every time: 2000 connections over 2000 keystrokes. *Follow-up:* How do you fix it without silencing the lint rule (challenge 1)?
5. Why is an empty dependency array a bug for a chat room effect? *Hint:* It never follows the room on screen: 60 of 61 messages for that room were missed and 56 from the first room were shown elsewhere. *Follow-up:* When is `[]` actually right?
6. What does a missing cleanup cost when the dependency is right? *Hint:* Every room switch left a socket open: 54 sockets at the end and 1547 message copies shown in the wrong room or as repeats. *Follow-up:* How does Strict Mode's double run expose this?
7. How do layout effects differ from passive effects? *Hint:* Layout effects run after DOM mutation and before paint; passive effects usually run after paint, though React can run them before paint after a click (challenge 2 orders them). *Follow-up:* When would you reach for a layout effect?
8. How do keys behave in a virtualized list (chapter 11)? *Hint:* Rows mount and unmount while scrolling, so a stable key keeps the right state with the right item. *Follow-up:* Where should per-row state live then?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-07/30-react-keys-lists-effects).

## Go further

- [Chapter 29](../29-react-reconciliation-model/) (reconciliation model): how keys feed the diff
- [Chapter 19](../../part-04/19-memory-leaks/) (memory leaks): the same listener growth measured as retained listeners
- [Chapter 11](../../part-03/11-virtualized-list/) (virtualized list): keys when rows mount and unmount as you scroll
- [Chapter 08](../../part-02/08-abort-races-and-stale/) (abort and stale): effects that fetch need cleanup too
