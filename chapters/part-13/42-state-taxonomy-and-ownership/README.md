# 42 · State Taxonomy and Ownership

> Level: L4 · Part 13 · Builds on: 09, 25

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/42-state-taxonomy-and-ownership/). Bug cases on this topic: [When Lifting State Creates Cascades](https://frontendcasebook.com/lifting-state-too-high/), [Optimistic UI When the Server Says No](https://frontendcasebook.com/optimistic-ui-rollback/), [Derived State Anti-Pattern](https://frontendcasebook.com/derived-state-anti-pattern/), [Event Bus vs Props (When to Stop)](https://frontendcasebook.com/event-bus-vs-props/).
<!-- casebook:end -->

## The problem

A todo feature shows a header with an open count, a filtered list and a details panel. The quick way to build it gives each part its own copy: the header stores `openCount`, the list stores `visible`, the panel stores the `selected` item. Every write must now update every copy. In the demo's 40 seeded actions, a fresh copy goes stale 4 times in the copied version, and those 4 desyncs leave the screen disagreeing with the data after 39 of the 40 actions, because nothing ever repairs the open count. The same 40 actions against one owner plus derived values produce 0 desyncs. The underlying list is identical in both runs; only the copies drift.

## How it works

![Diagram: duplicated copies, then single owner, then derived selectors](diagram.svg)

Start by sorting state into kinds, because each kind has a natural owner. `classifyState(traits)` checks traits in order: anything `derivable` from other state is `derived` and should not be stored at all; data `fromServer` is `server cache`, owned by a query cache (chapter 46); anything `shareableInLink` is `URL` state, owned by the router (chapter 25); `unsavedUserInput` is a `form draft`, owned by the form until submit; state `usedAcrossRoutes` is `global client` state for one app store; everything else is `local UI`, owned by the component that renders it. `OWNER` maps each kind to that owner.

For one feature, `reduce(state, action)` is the single owner: it holds only `items`, `filter`, `selectedId` and `nextId`, and `derive(state)` computes `count`, `openCount`, `visible` and `selected` on every read. `reduceDuplicated` keeps the same owned fields plus a `copies` view, and each handler updates the copies its author remembered: toggle, rename and remove all skip the panel copy, remove also skips the open count, and toggle keeps a row the filter now hides. `runDuplicated(actions)` compares the copies with `derive` after every action through `staleFields`, counting a desync each time a copy goes from fresh to stale and `staleActions` for every action that ends with any stale copy. `script(rng, n)` generates seeded actions that always target a live item.

## The code

- [`classifyState`, `OWNER`](state-taxonomy-and-ownership.ts)
- [`reduce`, `derive`](state-taxonomy-and-ownership.ts)
- [`reduceDuplicated`, `runDuplicated`, `runOwned`, `staleFields`](state-taxonomy-and-ownership.ts)
- [`script`](state-taxonomy-and-ownership.ts)

## Run it

```bash
npx tsx chapters/part-13/42-state-taxonomy-and-ownership/demo.ts
npx vitest run 42-state-taxonomy-and-ownership
```

<!-- demo-output:start -->
```text
MODEL: one todo feature, 40 seeded actions, state kept two ways
[1/3] Where each piece of state belongs
state              kind           owner
-----------------  -------------  --------------------------------
todo items         server cache   query cache (chapter 46)
active filter      URL            router (chapter 25)
new-todo text box  form draft     the form until submit
theme              global client  one app store
hovered row        local UI       the component that renders it
open count         derived        nobody: compute it in a selector
visible list       derived        nobody: compute it in a selector
[2/3] Copies vs one owner plus selectors
model                  desyncs  stale after  count  openCount  visible  selected
---------------------  -------  -----------  -----  ---------  -------  --------
duplicated copies      4        39/40        0      1          2        1
single owner + derive  0        0/40         0      0          0        0
  Source of truth identical in both runs: yes; only the copies drift.
[3/3] What the numbers mean
  A copy is a second owner. Every write must remember it, and the first one that forgets is a bug.

RESULT: duplicated copies: 4 desyncs over 40 actions; the screen disagrees with the data after 39.
        single owner plus derived values: 0 desyncs.
```
<!-- demo-output:end -->

## Trade-offs

Deriving on every read costs computation: filtering 10,000 items on each render is real work, which is why selectors are memoized and why a stored copy is sometimes tempting. A memoized selector keeps one owner and pays for its input selectors and a reference comparison per read, but only works if the owner updates immutably. Putting state in the URL makes it shareable and survives reload, at the cost of serialization and a history entry policy. Treating server data as a cache rather than app state means accepting staleness rules and invalidation (chapter 46) instead of a store that is always "the truth". A single global store is easy to inspect but couples unrelated features; colocated local state is cheap but cannot be shared without lifting it.

**Model limits:** the copied handlers are written with typical omissions, so the desync count depends on which updates the model forgets, not on a measured bug rate. There is no rendering, async loading or server round trip. What the model shows is structural: with one owner and derived values a desync cannot be written, while with copies every new write path is a new chance to forget one.

## How it's done in production

- React [Choosing the state structure](https://react.dev/learn/choosing-the-state-structure): avoid redundant and duplicated state, store ids rather than copied objects
- React [Sharing state between components](https://react.dev/learn/sharing-state-between-components): a single source of truth for each piece of state, lifted to the closest common parent
- Redux style guide, [Keep state minimal and derive additional values](https://redux.js.org/style-guide/#keep-state-minimal-and-derive-additional-values): store the minimum and compute the rest in selectors
- Redux [Deriving data with selectors](https://redux.js.org/usage/deriving-data-selectors) and [Reselect](https://github.com/reduxjs/reselect): memoized selectors and when they recompute
- TanStack Query, [Does this replace client state?](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state): separating server cache from client state

## Interview angle

1. How do you decide where a piece of state lives? *Hint:* Classify it first: derived values are not stored, server data belongs to a cache, shareable view state to the URL, unsaved input to the form, cross-route client state to one store, and the rest to the component that renders it. *Follow-up:* Where does the selected row of a table go if users share links to it?
2. Why is storing a copied object worse than storing its id? *Hint:* The copy is a second owner; when the original is changed or removed the copy shows old data, as the `selected` copy does in the demo. *Follow-up:* When is a snapshot copy what you actually want?
3. The demo's copied model has 4 desyncs but is wrong after 39 of 40 actions. Why the gap? *Hint:* A desync is the action where a fresh copy goes stale; nothing ever repairs the open count, so the decrement forgotten on action 2 keeps it wrong for every later action. *Follow-up:* Which copies recovered, and what repaired them?
4. How does server state differ from client state? *Hint:* Server state is a cache of data someone else owns, so it needs staleness, refetching and invalidation, while client state is owned by the app and is always current. *Follow-up:* What goes wrong when you copy query results into a global store?
5. When is it fine to store a derived value? *Hint:* When deriving is measurably expensive and you can memoize on input references, or when you need a historical snapshot rather than a live value. *Follow-up:* How do you prove a memoized selector is not recomputing every render?
6. How would you find duplicated state in an existing codebase? *Hint:* List every place a key is written; any key with more than one writer or owner is a candidate, which is what an ownership check over the module graph does. *Follow-up:* How would you enforce that in CI?
7. What belongs in the URL and what does not? *Hint:* Anything a shared or reloaded link should reproduce, such as filters, tab and selected id, belongs in the URL; transient UI like hover or an open tooltip does not (chapter 48). *Follow-up:* How do you avoid a history entry per keystroke?
8. A form edits a record loaded from the server. Who owns the field values? *Hint:* The server cache owns the saved record and the form owns a draft initialised from it until submit; mixing them either loses edits on refetch or shows stale data after save. *Follow-up:* What should happen if the record changes on the server while the form is open?

## Red flags

- Storing a value that can be computed from other state, such as a count or a filtered list
- Copying an object into a second place instead of storing its id
- Copying server responses into a global store and treating them as owned state
- Two modules that both write the same key
- Fixing a desync by adding another update call rather than removing the copy
- Keeping shareable view state only in memory, so links and reloads lose it

## Challenges

1. **`createSelector`**: a memoized selector built from input selectors and a combine function that recomputes only when an input returns a new reference, and reports `recomputations()`.
2. **`checkOwnership`**: given modules with `owns` and `writes` lists, report keys with more than one owner, writes by a module that does not own the key, and keys written but owned by nobody, sorted by key.

```bash
npx vitest run --config vitest.challenges.config.ts 42-state-taxonomy-and-ownership
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-13/42-state-taxonomy-and-ownership).

## Go further

- [Chapter 09](../../part-02/09-normalized-cache/) (normalized cache): the owner for server data, one entity in one place
- [Chapter 25](../../part-06/25-client-routing/) (client routing): the router as the owner of URL state
- [Chapter 43](../43-reactivity-models/) (reactivity models): how derived values get recomputed when their owner changes
- Kent C. Dodds, [Application state management with React](https://kentcdodds.com/blog/application-state-management-with-react): colocating state and keeping server cache separate
