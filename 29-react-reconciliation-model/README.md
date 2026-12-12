# 29 · React Reconciliation Model

> Level: L3 · Part 7 · Builds on: 02

> VDOM diff counters: the same props mean 0 child work. (No react package.)

## The problem

A parent re-render calls every child by default, and in a tree of hundreds of components most of that work produces output identical to the last render. Reconciliation decides what actually changes: React renders (calls components, which must be pure), diffs the result against the previous tree, then commits only the differences to the DOM. Knowing where it can bail out is the basis of every re-render question in an interview.

## How it works

![Diagram](../assets/29-react-reconciliation-model.svg)

`h(type, props, children, key)` builds a `VNode`, and `createReconciler().render(tree)` diffs it against the previous tree and returns `DiffStats` with `childWork`, `bailouts` and `commits`. If a node's type, key and shallow props match the last render it bails out and its subtree does no work; if they changed it commits and walks the children. The demo renders a three-child tree three times: the first render does 3 units of child work, an identical re-render does 0 with one bailout, and a changed prop does 3 again.

## The code

- [`createReconciler`](react-reconciliation-model.ts), [`h`](react-reconciliation-model.ts)

## Run it

```bash
npx tsx 29-react-reconciliation-model/demo.ts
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
[3/3] What the numbers mean
  Memo/bailout is why pure props protect subtrees.

RESULT: same props → 0 child work; prop change → 3 child work.
        VDOM model: same props ⇒ 0 child work.
```
<!-- demo-output:end -->

## Trade-offs

Bailouts through memo and stable props skip work but cost a comparison on every render, and they break when you pass a new object or function each time. Over-memoizing adds complexity with no measured gain, while under-memoizing lets one slow subtree re-render on every keystroke. Keys let reconciliation match items across renders, so moved items keep their state instead of being recreated. Measure re-renders with the profiler before optimising.

**Model limits:** a toy reconciler with shallow prop comparison; it omits fibers, hooks, context propagation, effects and React's own heuristics, such as a type change remounting a subtree.

## How it's done in production

- React [Render and commit](https://react.dev/learn/render-and-commit): the three steps this model counts
- React [`memo`](https://react.dev/reference/react/memo): the bailout, and why inline objects defeat it
- React [Preserving and resetting state](https://react.dev/learn/preserving-and-resetting-state): position, type and key decide identity
- React [Keeping components pure](https://react.dev/learn/keeping-components-pure): why render must have no side effects
- React legacy docs [Reconciliation](https://legacy.reactjs.org/docs/reconciliation.html): the diffing heuristics in the original words

## Interview angle

1. When does React re-render a child component? *Hint:* When its parent renders and it is not bailed out, or when its own state or context changes; props equality matters only if you opt in with memo. *Follow-up:* Which of those can you control from the parent?
2. How do memo and bailouts work, and when do they fail? *Hint:* memo skips a child whose props are shallow-equal, which fails when a new object, array or function is passed on every render. *Follow-up:* How do you stabilise a callback prop?
3. How do keys interact with reconciliation? *Hint:* Keys identify children across renders, so a moved item is matched and keeps its state instead of being destroyed and recreated. *Follow-up:* What happens to state when a key changes?
4. Why must the render phase be pure? *Hint:* React may call render more than once or discard the result, so side effects there cause duplicate or lost effects. *Follow-up:* How does Strict Mode surface violations?
5. When do side effects from a commit run? *Hint:* After the DOM is updated, in the commit phase: layout effects first, then passive effects after paint. *Follow-up:* Where would you read layout before paint?
6. Why do array index keys break component state? *Hint:* State attaches to position, so inserting or reordering items makes a row inherit another row's state. *Follow-up:* When is an index key actually fine?
7. How does interruptible rendering change the picture (see chapter 31)? *Hint:* Render can pause or restart, which is why it must be pure, while only the commit is atomic. *Follow-up:* What guarantees remain for the commit phase?
8. How do you measure unnecessary re-renders? *Hint:* Use the React profiler and render counts to find components that re-render with unchanged output, then fix the cause before adding memo. *Follow-up:* What would you fix first if one subtree dominates?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/29-react-reconciliation-model).

## Go further

- [Chapter 30](../30-react-keys-lists-effects/) (keys, lists and effects): identity and the effect lifecycle
- [Chapter 31](../31-react-concurrent-model/) (concurrent model): render work that can be interrupted
- [Chapter 11](../11-virtualized-list/) (virtualized list): avoiding the work instead of bailing out of it
- [Chapter 04](../04-layout-thrashing/) (layout thrashing): what the commit phase can cost
