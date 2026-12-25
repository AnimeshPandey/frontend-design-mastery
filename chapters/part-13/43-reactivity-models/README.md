# 43 · Reactivity Models

> Level: L5 · Part 13 · Builds on: 29, 31

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/43-reactivity-models/). Bug cases on this topic: [Stale Closures in useEffect](https://frontendcasebook.com/stale-closure-use-effect/).
<!-- casebook:end -->

## The problem

A dashboard binds 1,000 values to the screen and one of them changes. How much work the framework does next depends on its reactivity model more than on the size of the change. Re-rendering from the root visits all 1,000 components. Dirty checking re-evaluates every watcher, then all of them again to confirm nothing else changed, 2,000 evaluations, and each listener that writes a value an earlier watcher reads adds another full pass, so three such listeners make it 5,000. A dependency graph runs 1 effect. Graphs have their own trap: in a diamond (`b` and `c` both read `a`, `d` reads both) an eager push graph recomputes `d` twice and lets an effect see a half-updated value, a glitch.

## How it works

![Diagram: top-down render, then dirty checking, then signal graph](diagram.svg)

The file models three strategies on the same 1,000 bindings: a 1,000-node tree (`Tree`, branching 3) for the render models and 1,000 watchers for `digest`. `topDownRender` re-renders every component, as a React root update without memoization would (chapter 29). `memoRender` skips subtrees whose props did not change: it renders only the 7 components on `pathTo` the changed leaf and pays 18 prop comparisons, one for each child of a component that rendered. `digest(before, after)` is AngularJS-style dirty checking: it re-evaluates every watcher each pass until a pass finds no change, and throws after `ttl` passes (10 by default) when writes keep cycling.

`createSignalGraph()` builds fine-grained signals. `signal(v)` holds a value, `computed(fn)` derives one and records which signals and computeds `fn` read, and `effect(fn)` runs side effects and returns `dispose`. A `set` is push-dirty, pull-value: it only marks dependents stale and queues effects, then each effect pulls fresh values in id order, and a computed recomputes only when read while stale. Dependencies are re-tracked on every run, so a branch the computed no longer reads stops waking it. `createEagerGraph()` recomputes dependents depth-first as soon as a source changes. In the demo's diamond the eager graph does 4 recomputes, 2 effect runs and 1 glitch, and the pull graph does 3 recomputes, 1 effect run and 0 glitches, with the same final value of 7.

## The code

- [`createSignalGraph`](reactivity-models.ts)
- [`createEagerGraph`](reactivity-models.ts)
- [`topDownRender`, `memoRender`, `pathTo`](reactivity-models.ts)
- [`digest`](reactivity-models.ts)

## Run it

```bash
npx tsx chapters/part-13/43-reactivity-models/demo.ts
npx vitest run 43-reactivity-models
```

<!-- demo-output:start -->
```text
MODEL: one value changes in a 1,000-binding dashboard
[1/3] Work to propagate one leaf update
strategy         work  unit
---------------  ----  ---------------------------
top-down render  1000  component renders
memoized render  25    renders 7 + prop checks 18
dirty checking   2000  watcher evals over 2 passes
signal graph     1     effect runs
  3 listeners each writing an earlier watcher: 5000 evals over 5 passes.
[2/3] Diamond: a → b, a → c, d = b + c, one effect reads d
graph              recomputes  effectRuns  glitches  final d
-----------------  ----------  ----------  --------  -------
eager push         4           2           1         7
push-dirty / pull  3           1           0         7
[3/3] What the numbers mean
  Re-rendering and re-checking scale with the UI; a dependency graph scales with the change.

RESULT: one leaf: top-down 1000 renders, dirty checking 2000 evals, signals 1 effect run.
        diamond: eager 4 recomputes and 1 glitch; pull 3 recomputes and 0 glitches.
```
<!-- demo-output:end -->

## Trade-offs

Top-down rendering is the simplest model to reason about: state is plain data and the view is a function of it, but every update pays for the whole subtree unless you add memoization, and memoization costs prop comparisons and stale-closure bugs. Dirty checking also takes plain objects, with no wrappers, but its cost scales with the number of bindings and the number of passes, and a write inside a watcher can make it loop until the TTL. Signals make an update cost proportional to its dependents, at the price of wrapping state in `signal()`, keeping a subscription graph in memory, and needing disposal: an effect nobody disposes stays subscribed, so its sources keep it alive and running. Eager push is easy to build and glitches on diamonds; push-dirty, pull-value avoids glitches but needs a stale flag per node and a scheduler for effects.

**Model limits:** the tree is a complete 3-ary tree and every render or evaluation costs one unit, while real components vary by orders of magnitude and React bails out early in more places than `memoRender` does. AngularJS also stops the final pass at the last watcher that changed, and throws only when an 11th pass still finds changes. The signal graph is synchronous with no batching, scheduling or async effects. The ratios still hold: work in re-rendering and dirty checking grows with the UI, work in the graph grows with the change.

## How it's done in production

- TC39 [Signals proposal](https://github.com/tc39/proposal-signals): a Stage 1 proposal for a common model of `State`, `Computed` and a `Watcher`, drafted with input from several frameworks' authors
- Angular [Signals guide](https://angular.dev/guide/signals): `signal`, `computed` and `effect`, with lazy, memoized computeds
- Vue [Reactivity in depth](https://vuejs.org/guide/extras/reactivity-in-depth.html): dependency tracking through proxies and ref getters, and effects that re-run when a dependency changes
- Preact [Signals](https://preactjs.com/guide/v10/signals/): signals that update text nodes without re-rendering the component
- React [Render and commit](https://react.dev/learn/render-and-commit) and [`memo`](https://react.dev/reference/react/memo): the top-down model and its opt-out
- AngularJS [Scopes](https://docs.angularjs.org/guide/scope) and [`$digest`](https://docs.angularjs.org/api/ng/type/$rootScope.Scope#$digest): the `$digest` loop, watchers and the 10-iteration limit
- [Reactively](https://github.com/milomg/reactively): a push-dirty, pull-value library under 1 KB gzipped, with clean, check and dirty node states

## Interview angle

1. One value changes in a 1,000-component dashboard. How much work does each reactivity model do? *Hint:* Top-down render visits 1,000 components, dirty checking evaluates every watcher, then again in a confirming pass (2,000), a signal graph runs the 1 effect that reads it. *Follow-up:* Which of those numbers grows when you add more widgets that do not read the value?
2. What is a glitch, and how does a signal library avoid it? *Hint:* An effect sees a derived value computed from a mix of old and new inputs; marking dependents stale on write and pulling values in order means each computed reads only fresh inputs. *Follow-up:* Why does pushing values depth-first produce the glitch on a diamond?
3. Why do signal libraries re-track dependencies on every run? *Hint:* A computed with a conditional reads different signals on different runs, so keeping old edges would wake it for values it no longer uses. *Follow-up:* What does that cost on a computed that reads 500 signals?
4. How does `React.memo` change the top-down cost, and what does it charge you? *Hint:* It skips subtrees with equal props, cutting 1,000 renders to 7 plus 18 comparisons, but every memoized child pays a comparison and inline objects or callbacks defeat it. *Follow-up:* When would you reach for a compiler instead of manual memoization (chapter 29)?
5. Why did AngularJS cap the digest at 10 iterations? *Hint:* A watcher listener that writes a watched value forces another pass, and a cycle would never settle; the cap turns an infinite loop into an error. *Follow-up:* How would you find which watcher causes extra passes?
6. When is the top-down model the better choice despite the extra work? *Hint:* When updates touch most of the screen anyway, when state is plain serialisable data, and when concurrent rendering can split the work (chapter 31). *Follow-up:* How do signals interact with a scheduler that can pause rendering?
7. What leaks if an effect is never disposed? *Hint:* The source keeps a reference to the effect in its subscriber set, so the effect, its closure and everything it captured stay alive and keep running. *Follow-up:* How do owner scopes tie disposal to a component's lifetime?
8. How would you batch two writes so an effect runs once? *Hint:* Defer the effect flush while a batch depth counter is above zero and flush once when the outermost batch exits. *Follow-up:* What should a read inside the batch return for a computed whose input just changed?

## Red flags

- Calling a reactivity model "fast" without saying what its cost scales with: the UI size or the change size
- Pushing derived values eagerly and letting effects observe half-updated state
- Effects that write signals they also read, creating update loops
- Effects or subscriptions created without an owner that disposes them
- Wrapping every value in `memo` or a signal without measuring where renders actually go
- Using a digest or watcher loop with no iteration limit

## Challenges

1. **`createBatchingGraph`**: a signal graph with `batch(fn)`: two writes inside a batch run each effect once, and nested batches flush only when the outermost one exits.
2. **`createScopedGraph`**: a signal graph with `scope(fn)` that returns `dispose`; disposing stops every effect created inside and removes their subscriptions, so `subscribers(signal)` returns 0.

```bash
npx vitest run --config vitest.challenges.config.ts 43-reactivity-models
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-13/43-reactivity-models).

## Go further

- [Chapter 29](../../part-07/29-react-reconciliation-model/) (React reconciliation model): what a top-down render actually compares
- [Chapter 31](../../part-07/31-react-concurrent-model/) (React concurrent model): splitting top-down work so it can be interrupted
- [Chapter 09](../../part-02/09-normalized-cache/) (normalized cache): one entity in one place, so a change has one source to notify
- [Chapter 02](../../part-01/02-event-loop/) (event loop): where an effect flush runs relative to rendering
- Ryan Carniato, [A hands-on introduction to fine-grained reactivity](https://dev.to/ryansolid/a-hands-on-introduction-to-fine-grained-reactivity-3ndf): signals, reactions and derivations, and why dependencies are rebuilt on every run
