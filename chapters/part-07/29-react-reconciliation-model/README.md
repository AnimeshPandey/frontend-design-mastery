# 29 · React Reconciliation Model

> Level: L3 · Part 7 · Builds on: 02

> VDOM diff counters: the same props mean 0 child work. (No react package.)

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/29-react-reconciliation-model/). Bug cases on this topic: [Context Without a Re-render Storm](https://frontendcasebook.com/context-rerender-storm/), [When React.memo Makes Things Worse](https://frontendcasebook.com/memo-when-it-lies/).
<!-- casebook:end -->

## The problem

A parent re-render calls every child by default, and in a tree of hundreds of components most of that work can produce output identical to the last render. Reconciliation decides what actually changes: React renders (calls components, which must be pure), diffs the result against the previous tree, then commits only the differences to the DOM. Knowing where it can bail out is the basis of every re-render question in an interview.

## How it works

![Diagram: props=, then skip, then work=0](diagram.svg)

`h(type, props, children, key)` builds a `VNode`, and `createReconciler().render(tree)` diffs it against the previous tree and returns `DiffStats` with `childWork`, `bailouts` and `commits`. If a node's type, key and shallow props match the last render it bails out and its subtree does no work; if they changed it commits and walks the children. The demo renders a three-child tree three times: the first render does 3 units of child work, an identical re-render does 0 with one bailout, and a changed prop does 3 again.

The third comparison asks where state should live. `formTree` builds a page of 275 components (a header, a sidebar with 20 items, a form with 50 fields and a table with 200 rows; the context case adds a provider) and `renderPass` follows React's rule: a component renders when its own state, a context it reads or a store selection changed, or when its parent rendered and `memo` did not stop it. The model charges 0.1 ms per field, 0.25 ms per table row and 0.002 ms per check. With the form values in App state, one keystroke rendered all 275 components in 57.1 ms, a long task on every key. Wrapping the children in `memo` cut that to 3 renders after 54 prop comparisons (0.608 ms), but only while every prop stays stable. Putting the values in one context that every field reads rendered 51 components, the provider and its 50 fields, since each consumer re-renders when the context value changes. An external store where each field selects its own value rendered 1 component after 50 selector runs, and state kept inside the field rendered just 1.

## The code

- [`createReconciler`](react-reconciliation-model.ts), [`h`](react-reconciliation-model.ts)

## Run it

```bash
npx tsx chapters/part-07/29-react-reconciliation-model/demo.ts
npx vitest run 29-react-reconciliation-model
```

<!-- demo-output:start -->
```text
SIMULATION: VDOM reconciler — same props bailout vs prop change
[1/3] Diff counters
render       childWork  bailouts  commits
-----------  ---------  --------  -------
initial      3          0         4
same props   0          1         0
prop change  3          3         1
[2/3] What changed
  Identical props bail out — zero child work on the second pass.
  A prop change commits and walks children again.
[3/3] One keystroke in a 275-component page: where the form state lives
form state                                          components rendered  memo or selector checks  ms per keystroke
--------------------------------------------------  -------------------  -----------------------  ----------------
form values in App state                            275                  0                        57.1
in App state, children wrapped in memo              3                    54                       0.608
in a context every field reads                      51                   1                        5.102
in an external store, each field selects its value  1                    50                       0.2
in the field's own state                            1                    0                        0.1

RESULT: same props → 0 child work; prop change → 3 child work.
        VDOM model: same props ⇒ 0 child work.
        one keystroke: App state rendered 275 components in 57.1 ms; memo 3 after 54 checks; a shared context 51; a store with selectors 1 after 50 selector runs; local state 1.
```
<!-- demo-output:end -->

## Trade-offs

Bailouts through memo and stable props skip work but cost a comparison on every render, and they break when you pass a new object or function each time. Over-memoizing adds complexity with no measured gain, while under-memoizing lets one slow subtree re-render on every keystroke. Keys let reconciliation match items across renders, so moved items keep their state instead of being recreated. Measure re-renders with the profiler before optimising.

Moving state down usually beats memo: state that lives next to the component that reads it touches nothing else, and no prop has to stay stable for that to hold. When many components need the value, a store with selectors keeps each re-render local; a single context re-renders every consumer.

**Model limits:** a toy reconciler that shallow-compares every node's props, as if each were wrapped in `memo`; it omits fibers, hooks, effects and React's own heuristics, such as a type change remounting a subtree. The state comparison gives every component a fixed render cost, treats a context consumer as re-rendering on any change to the value, and leaves out the DOM work the commit does.

## How it's done in production

- React [Render and commit](https://react.dev/learn/render-and-commit): trigger, render and commit; the model counts the last two
- React [`memo`](https://react.dev/reference/react/memo): the bailout, and why inline objects defeat it
- React [Preserving and resetting state](https://react.dev/learn/preserving-and-resetting-state): position, type and key decide identity
- React [Keeping components pure](https://react.dev/learn/keeping-components-pure): why render must have no side effects
- React legacy docs [Reconciliation](https://legacy.reactjs.org/docs/reconciliation.html): the diffing heuristics in the original words

## Interview angle

1. When does React re-render a child component? *Hint:* When its own state, a context it reads or a store selection changes, or its parent renders and `memo` does not stop it: App-level state rendered all 275 components on one keystroke. *Follow-up:* Which of those can the parent control?
2. How do `memo` and bailouts work, and when do they fail? *Hint:* `memo` skips a child with shallow-equal props: 3 renders after 54 comparisons, lost as soon as a new object or function is passed each render (challenge 2 writes a comparator). *Follow-up:* How do you stabilise a callback prop?
3. Why can a context make re-renders worse? *Hint:* Every consumer re-renders when the value changes: one context for all form values rendered 51 components per keystroke. *Follow-up:* How would you split that context?
4. What do store selectors buy over context? *Hint:* Each field re-renders only when its own slice changes: 1 render after 50 selector runs. *Follow-up:* What happens if a selector returns a new object every time?
5. Why move state down before adding `memo`? *Hint:* State in the field rendered 1 component with no comparisons at all, and nothing has to stay stable. *Follow-up:* How does the form then read all values on submit?
6. How do keys interact with reconciliation? *Hint:* Keys identify children across renders, so a moved item keeps its state instead of being recreated (challenge 1 swaps two). *Follow-up:* Why do index keys break row state?
7. Why must the render phase be pure? *Hint:* React may call render more than once or discard it, so side effects there are duplicated or lost; DOM changes wait for the commit, once the whole tree has rendered (chapter 31). *Follow-up:* How does Strict Mode surface violations?
8. How do you measure unnecessary re-renders? *Hint:* Use the React profiler and render counts to find components that render with unchanged output; one keystroke costing 57.1 ms points at state placed too high. *Follow-up:* What would you fix first if one subtree dominates?

## Red flags

- Passing a new object or inline function as a prop to a memoized child on every render
- Side effects such as mutations or fetches in the render phase
- Using the array index as a key in a list that reorders
- Wrapping everything in memo without a profile showing a problem

## Challenges

1. **`createKeyedReconciler`**: match children by key so a reorder reports `moves` and no `creates`.
2. **`createMemoReconciler`**: accept a custom comparator so deep-equal props bail out.

```bash
npx vitest run --config vitest.challenges.config.ts 29-react-reconciliation-model
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-07/29-react-reconciliation-model).

## Go further

- [Chapter 30](../30-react-keys-lists-effects/) (keys, lists and effects): identity and the effect lifecycle
- [Chapter 31](../31-react-concurrent-model/) (concurrent model): render work that can be interrupted
- [Chapter 11](../../part-03/11-virtualized-list/) (virtualized list): avoiding the work instead of bailing out of it
- [Chapter 04](../../part-01/04-layout-thrashing/) (layout thrashing): what the commit phase can cost
