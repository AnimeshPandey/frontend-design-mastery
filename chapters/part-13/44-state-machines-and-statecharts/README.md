# 44 · State Machines and Statecharts

> Level: L4 · Part 13 · Builds on: 08, 10

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/44-state-machines-and-statecharts/). Bug cases on this topic: [Multi-Step Wizard State Machine](https://frontendcasebook.com/form-multi-step-wizard/), [State Machines for Wizards](https://frontendcasebook.com/finite-state-machines-ui/).
<!-- casebook:end -->

## The problem

A fetch button usually starts with three booleans: `loading`, `error` and `success`. Three booleans can represent 8 combinations, but the button has only 4 valid ones: idle, loading, success and failure. Each handler sets its own flag and clears the obvious one, and the other 4 combinations become reachable: a retry after an error shows a spinner and the old error together, and a failed retry, or a rejection that arrives after a cancel, shows an error next to the old success. In the demo's 10,000 seeded events, with double clicks, cancels and late responses, the flags reach all 4 impossible combinations and spend 6,461 steps in one. A state machine for the same button reaches 0.

## How it works

![Diagram: boolean flags, then finite states, then statechart](diagram.svg)

`flagReducer(flags, event)` is the boolean version, written the way handlers usually are: `FETCH` sets `loading`, `RESOLVE` sets `success` and clears the other two, `REJECT` sets `error` and clears `loading`, and `CANCEL` clears `loading`. `combo` names the current combination and `isImpossible` flags any with more than one flag set.

`createMachine(config)` takes an `initial` state and, for each state, the events it handles in `on`. `transition(state, event)` returns the target, or the same state when the current state does not handle the event, so a late `RESOLVE` while idle does nothing. `fetchMachine` declares the four states, and `reachable(events)` walks the transitions to confirm only those four exist. `flagsOf(state)` projects a state back onto the three flags for rendering, so every projection is valid by construction.

`script(rng, steps)` generates the events a real button sees: a fetch when idle; a response, rejection, cancel or second click while loading; and, after a cancel or a second click, a late response that arrives later. `explore(events)` runs both models over the same events and counts impossible combinations, steps spent in one, late events that changed what is shown, and events the machine ignored (1,618 in the demo).

## The code

- [`flagReducer`, `combo`, `isImpossible`](state-machines-and-statecharts.ts)
- [`createMachine`, `fetchMachine`, `flagsOf`](state-machines-and-statecharts.ts)
- [`script`, `explore`](state-machines-and-statecharts.ts)

## Run it

```bash
npx tsx chapters/part-13/44-state-machines-and-statecharts/demo.ts
npx vitest run 44-state-machines-and-statecharts
```

<!-- demo-output:start -->
```text
MODEL: a fetch button, 10,000 seeded events with double clicks, cancels and late responses
[1/3] State space
model                 representable                              valid
--------------------  -----------------------------------------  -----
3 boolean flags       2^3 = 8 combinations                       4
finite state machine  4 states: idle, loading, success, failure  4
[2/3] What the run reached
model          impossible combos  steps in one  late events applied
-------------  -----------------  ------------  -------------------
boolean flags  4                  6461          403
state machine  0                  0             0
  Flags reached: error+success, loading+error, loading+error+success, loading+success.
  The machine ignored 1618 events its current state does not handle.
[3/3] What the numbers mean
  Flags make every combination representable; a machine makes only the valid ones representable.

RESULT: boolean flags: 4 impossible combinations, 6461 of 10000 steps in one.
        state machine: 0 impossible combinations; 1618 events ignored by the current state.
```
<!-- demo-output:end -->

## Trade-offs

A machine makes impossible states unrepresentable and puts every transition in one table you can read, test and draw, but it costs a definition up front and some indirection: a one-off toggle does not need one. A plain discriminated union (`{ status: "loading" } | { status: "success", data }`) gets most of the benefit with no library, while a statechart library adds hierarchy, parallel regions, history, delayed transitions and visual tooling at the cost of a dependency and a new vocabulary. Ignoring unhandled events is safe for late responses, but can also hide a missing transition, so log ignored events in development.

**Model limits:** events carry no request id, so a late response that arrives while a newer request is loading is accepted by both models; that race needs request ids or aborts (chapter 08). There is no data payload, no retry count and no timing. The ratio still holds: the flags allow 8 combinations and wander into the 4 invalid ones; the machine can only be in the 4 states it declares.

## How it's done in production

- Stately, [State machines and statecharts](https://stately.ai/docs/state-machines-and-statecharts): the XState model of states, events and transitions
- Stately, [History states](https://stately.ai/docs/xstate/v5/history-states) and [Delayed transitions](https://stately.ai/docs/xstate/v5/delayed-transitions): the two statechart features the challenges build
- W3C [SCXML](https://www.w3.org/TR/scxml/): the standard statechart semantics: compound states, history and transition selection
- [statecharts.dev](https://statecharts.dev/): why statecharts, with worked examples and the vocabulary
- Kent C. Dodds, [Stop using isLoading booleans](https://kentcdodds.com/blog/stop-using-isloading-booleans): the boolean problem in React components

## Interview angle

1. Why do boolean flags for async UI produce bugs? *Hint:* Three flags represent 8 combinations and the UI has 4 valid ones; a handler that forgets to clear a flag can reach an invalid one, as the demo's flags do in 6,461 of 10,000 steps. *Follow-up:* Which invalid combination did your last project actually ship?
2. What does a state machine guarantee, and what does it not? *Hint:* It can only be in a declared state and only moves along declared transitions; it does not stop a stale response for an older request from being accepted while a newer one loads. *Follow-up:* How do you combine a machine with request ids from chapter 08?
3. What should a machine do with an event its current state does not handle? *Hint:* Ignore it, which is what discards a late response after cancel; in development, log it so a missing transition is noticed. *Follow-up:* When should an unhandled event be an error instead?
4. How is a statechart different from a flat state machine? *Hint:* It adds hierarchy (a parent handles events for all its children, so shared transitions are written once), parallel regions (which keep the state count from exploding), history and delayed transitions. *Follow-up:* How many flat states would an editor with three independent toggles need?
5. What is a history state for? *Hint:* Leaving a compound state and coming back resumes its last child, such as returning to the preview tab after saving. *Follow-up:* Shallow or deep history: which do you need for nested tabs?
6. Why must delayed transitions be cancelled on exit? *Hint:* A timer started by a toast state that fires after the user closed it would close or open the wrong toast; exiting the state must clear its timers. *Follow-up:* How do you test that without waiting in real time?
7. When is a discriminated union enough instead of a machine library? *Hint:* When there are few states and transitions live in one reducer; a library pays off with hierarchy, timers, parallel regions and visualisation. *Follow-up:* How would you migrate a union to a machine later?
8. How do you test a state machine? *Hint:* Enumerate reachable states, then drive seeded event sequences and assert invariants after every step, as the property test does with 40 seeds of 2,000 events. *Follow-up:* How would you generate tests that cover every transition at least once?

## Red flags

- Separate `isLoading`, `isError` and `isSuccess` booleans that can all be true
- Handlers that set one flag and rely on others being cleared somewhere else
- Accepting a response after the user cancelled or navigated away
- Timers started in one state that keep running after the state is left
- A state machine whose transitions are spread across components instead of one definition
- Encoding every combination of independent toggles as flat states instead of parallel regions

## Challenges

1. **`createHierarchicalMachine`**: an interpreted machine with compound states named `parent.child`, events bubbling from child to parent, and `history: true` resuming the last child on re-entry; `send(event)` returns the new value and `value()` reads it.
2. **`createTimedMachine`**: a machine whose states can declare `after: { ms: target }`, scheduled on a `Clock`; leaving the state cancels its timers, and `pendingTimers()` reports how many are live.

```bash
npx vitest run --config vitest.challenges.config.ts 44-state-machines-and-statecharts
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-13/44-state-machines-and-statecharts).

## Go further

- [Chapter 08](../../part-02/08-abort-races-and-stale/) (abort, races and stale responses): the request-id half of the late-response problem
- [Chapter 10](../../part-02/10-optimistic-ui/) (optimistic UI): states for pending, confirmed and rolled-back writes
- [Chapter 42](../42-state-taxonomy-and-ownership/) (state taxonomy and ownership): where a machine's state lives
- David Harel, "Statecharts: a visual formalism for complex systems" (1987): the paper that introduced hierarchy, concurrency and history
