# 154 · Event Emitters

> Level: L4 · Part 28 · Builds on: 02

## The problem

A `once` listener works in the first test. Then a save button stops updating the status bar, and only on the first save. The emitter removed the `once` listener from the array it was looping over, every later entry moved down one place, and the loop skipped the next one. A second bug sits beside it: `off` with a `once` listener cannot find the wrapper, `indexOf` answers -1, and `splice(-1, 1)` removes an unrelated listener. The demo shows the skipped listener in its first case.

## How it works

![Diagram: emit, then listener list, then every handler](diagram.svg)

An emitter is a map from event name to listeners. The design questions are all about change during an emit, and about failure.

`createEmitter` copies the listeners before calling them. A listener added during an emit runs from the next one, and a listener removed during an emit still runs this time. It keys each entry by the function the caller passed, with the wrapper as the value, so `off` finds a `once` listener. The same map ignores a second copy of a function. A listener that throws does not silence the others: errors are collected and thrown together afterwards.

Those are choices, and the two real emitters choose differently. Node's `EventEmitter` also copies, so a removed listener still runs, but it keeps duplicates, and a throw stops the listeners after it. The DOM standard skips a listener removed during dispatch, ignores a duplicate registration, and reports an exception without stopping the others. It also copies the list first, so a listener added to the same target during dispatch does not run.

The demo runs in Node, and Node's `EventTarget` does run that added listener (`a b c`). Chromium 159 and Firefox 159 give `a b`, as the standard says. Code that runs in both places should not depend on it.

### Typing names and payloads

One type maps each event name to the value it carries, and `Emitter<E>` uses it for both `on` and `emit`:

```ts
type AppEvents = { saved: { id: string }; failed: Error };
const emitter = createEmitter<AppEvents>();

emitter.on("saved", ({ id }) => show(id)); // id is a string
emitter.emit("saved", {});                 // does not compile
emitter.emit("save", { id: "a2" });        // does not compile
```

The types are gone at run time. A payload from a socket or `postMessage` still needs checking before it is emitted.

## The code

- [`createLiveEmitter`](event-emitters.ts): the short answer
- [`createEmitter`](event-emitters.ts): copy on emit, keyed by the caller's function, errors kept apart

## Run it

```bash
npx tsx chapters/part-28/154-event-emitters/demo.ts
npx vitest run 154-event
```

<!-- demo-output:start -->
```text
MODEL: two or three listeners, one emit
[1/1] Which listeners ran
case                           live array          createEmitter    Node EventEmitter   Node EventTarget
-----------------------------  ------------------  ---------------  ------------------  ----------------
first listener removes itself  a                   a b              a b                 a b             
first removes the second       a                   a b              a b                 a               
first adds a third             a b c               a b              a b                 a b c           
same function added twice      a a                 a                a a                 a               
first one throws               none (emit throws)  b (emit throws)  none (emit throws)  b               

RESULT: the live array skips a listener as soon as one removes itself.
        Node's own two emitters disagree in 4 of 5 cases, so "like the real one" is not a specification.
```
<!-- demo-output:end -->

## Trade-offs

Copying on every emit costs an array per call. It is worth it for user interface events and may matter for a stream of thousands of values a second, where copying only when the list changes is cheaper. Throwing after the loop keeps listeners independent but hands the publisher errors it did not cause; reporting them to an error handler is the other choice. An emitter also hides who depends on whom. When there is one consumer, a callback is easier to follow.

**Model limits:** no wildcard names, priorities or asynchronous listeners. A listener that returns a rejected promise is not caught. Listeners are held strongly, so forgetting to unsubscribe keeps them and everything they close over in memory.

## How it's done in production

- DOM Standard, [dispatching events](https://dom.spec.whatwg.org/#dispatching-events): the listener list is cloned, and removed listeners are skipped
- Node.js, [`EventEmitter`](https://nodejs.org/api/events.html#emitteremiteventname-args): synchronous calls in order of registration
- MDN, [`addEventListener`](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener): duplicates, `once` and `signal`

## Interview angle

1. Write `on`, `off`, `once` and `emit`. *Hint:* Decide what happens when the list changes during an emit. *Follow-up:* Why does `once` make `off` harder?
2. Why did one listener not run? *Hint:* The array shrank while it was being looped over. *Follow-up:* What are two fixes?
3. A listener throws. What should the rest do? *Hint:* Independent subscribers should not break each other. *Follow-up:* Where should the error go?
4. Should adding the same function twice call it twice? *Hint:* The DOM and Node answer differently. *Follow-up:* Which behaviour would hide an accidental second subscription?
5. How do you avoid leaks with subscriptions? *Hint:* Return an unsubscribe function or take a signal. *Follow-up:* How would you find a leak in a running page?
6. Does `emit` call listeners synchronously? *Hint:* In both real emitters, yes. *Follow-up:* What changes if you defer them?
7. How do you type event names and payloads? *Hint:* One type maps each name to its value. *Follow-up:* What stops a wrong payload at compile time?
8. When would you not use an emitter? *Hint:* When the flow has one known consumer. *Follow-up:* What makes event chains hard to debug?

## Red flags

- Splicing the array that `emit` is iterating
- Calling `splice` with the result of `indexOf` without checking for -1
- A `once` wrapper that the caller cannot remove
- No way to unsubscribe
- Saying your emitter behaves "like the DOM" without naming which behaviour

## Challenges

1. **`waitFor`**: a promise for the next value of an event, which rejects and unsubscribes when an `AbortSignal` aborts.
2. **`withAny`**: wrap an emitter so that one handler hears every event, before the named listeners do, and can stop listening.

```bash
npx vitest run --config vitest.challenges.config.ts 154-event
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-28/154-event-emitters).

## Go further

- [Chapter 19](../../part-04/19-memory-leaks/) (memory leaks): what a forgotten subscription keeps alive
- [Chapter 155](../155-lru-cache-and-memoize/) (caches): the next primitive with a hidden edge
