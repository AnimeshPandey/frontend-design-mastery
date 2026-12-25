# 10 · Optimistic UI

> Level: L4 · Part 2 · Builds on: 08, 09

> Paint the success state at t=0; confirm on RTT or rollback to the exact snapshot.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/10-optimistic-ui/). Bug cases on this topic: [Optimistic UI and Perceived Speed](https://frontendcasebook.com/optimistic-ui-feels-instant/), [Optimistic UI When the Server Says No](https://frontendcasebook.com/optimistic-ui-rollback/).
<!-- casebook:end -->

## The problem

A like button that waits 200 ms RTT no longer feels instant: [web.dev's RAIL model](https://web.dev/articles/rail#focus_on_the_user) says past 100 ms the connection between action and reaction breaks. Optimistic UI updates local state immediately, sends the request, then **confirms** or **rolls back**. Without snapshots, a failure leaves the UI showing state that is not true, or applies the change twice on retry.

## How it works

![Diagram: optimistic, then server, then rollback](diagram.svg)

`OptimisticQueue<S>`:

- `apply(id, next)`: store snapshot, set state to `next` immediately
- `confirm(id)`: drop snapshot; keep current state
- `rollback(id)`: restore exact pre-apply snapshot

Demo contrasts optimistic paint at 0 ms vs pessimistic paint at RTT, plus a failed like rollback.

The third comparison asks which actions deserve optimism. `trials` draws 10,000 uses of four actions, each with its own failure rate and response time, and assumes people move on about 2 s after they see success. Optimistic likes saved 1992 s of waiting; of 16 failures, 2 arrived after the person had moved on. Renames failed 6% of the time because the name was taken, so 554 people watched a rename snap back, a rollback rate high enough to check the name before showing success. Payments saved the most waiting, 27293 s, because they are slow, and the same slowness hid their failures: 245 of 360 arrived after the person had left believing they had paid.

Server truth wins over client truth: optimistic state is a guess until the response arrives. Optimistic concurrency sends the version or ETag the client last read with each write, so the server refuses an edit made against stale data instead of overwriting a newer one. A stale ETag in `If-Match` is usually refused with 412 Precondition Failed ([RFC 9110 §13.1.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1)); a stale version number may get 409 Conflict ([§15.5.10](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.10)).

## The code

- [`OptimisticQueue`](optimistic-ui.ts): apply / confirm / rollback

## Run it

```bash
npx tsx chapters/part-02/10-optimistic-ui/demo.ts
npx vitest run 10-optimistic-ui
```

<!-- demo-output:start -->
```text
SIMULATION: like button; network RTT 200 ms on fake clock
[1/3] Paint time: optimistic vs pessimistic; rollback restores snapshot
path                 UI paint at ms  liked after  count
-------------------  --------------  -----------  -----
optimistic apply     0               true         11
optimistic confirm   200             true         11
pessimistic wait     200             true         11
rollback after fail  200             false        10
[2/3] What changed
  Optimistic painted at t=0 and confirmed at RTT; pessimistic waited RTT to paint.
  Failed like rolled back from 11 → 10 (exact snapshot).
[3/3] 10,000 of each action shown optimistically: waiting saved against failures
action                              failure rate %  waiting saved s  rollbacks seen  failures after the person moved on
----------------------------------  --------------  ---------------  --------------  ----------------------------------
like a post                         0.2             1992             14              2
add to cart                         1               3019             77              14
rename a file (name already taken)  6               2483             554             74
pay for an order                    4               27293            115             245

RESULT: optimistic paint 0 ms / confirm 200 ms; pessimistic paint 200 ms.
        Rollback restores the pre-apply snapshot exactly.
        10,000 each: likes saved 1992 s of waiting with 2 failures after the person moved on; renames showed 554 rollbacks; payments saved 27293 s but 245 of 360 failures arrived after the person had left believing they paid.
```
<!-- demo-output:end -->

**Experiment:** Apply two likes without confirming the first. What should `rollback("like-1")` restore?

## Trade-offs

| | Optimistic | Pessimistic |
|---|---|---|
| Feel | Instant | Waits for server |
| Complexity | Snapshots, ordering, conflicts | Simpler |
| Bad fit | Payments, irreversible deletes without undo | Frequent small actions on slow networks |

Optimistic updates trade correctness risk for perceived speed: you now own rollback, ordering and duplicate-submit protection. Watch the rollback rate; if it climbs, the optimism is lying to users and a pessimistic flow is the honest choice.

Optimism suits fast, rarely failing, reversible actions. A slow action turns its failures into silent ones because people have moved on by the time the response arrives; show a pending state for those, or make sure a failure reaches the person wherever they are now.

**Model limits:** one queue of whole-state snapshots with instant confirm or rollback; it omits overlapping writes to the same entity that resolve out of order, retries and server-side merges. The action audit uses invented failure rates and response times and assumes people leave after 2 s on average.

## How it's done in production

- Relay [optimistic updates](https://relay.dev/docs/guided-tour/updating-data/graphql-mutations/#optimistic-updates): write the expected response into the store, roll it back when the mutation completes or fails
- Linear [keeps a local database in each client](https://linear.app/now/rebuilding-delta-sync-read-path), so changing an issue's status needs no network round trip
- Track rollback rate as a product metric
- React docs [`useOptimistic`](https://react.dev/reference/react/useOptimistic): the framework primitive for the same idea
- TanStack Query [optimistic updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates): snapshot, mutate, roll back on error
- Apollo Client [optimistic UI](https://www.apollographql.com/docs/react/performance/optimistic-ui): optimistic responses layered over the cache

## Interview angle

1. When is optimistic UI worth the complexity? *Hint:* When failures are rare, the action is reversible and latency is noticeable: likes saved 1992 s of waiting across 10,000 taps with 16 failures. *Follow-up:* When is it the wrong choice?
2. How do you roll back a failed like? *Hint:* Snapshot on apply, restore on failure and say so; the demo's failed like went from 11 back to exactly 10. *Follow-up:* What if two likes are in flight and only the first fails?
3. Why is optimism risky for slow actions? *Hint:* Payments saved 27293 s of waiting, but 245 of 360 failures arrived after the person had left believing they paid. *Follow-up:* Where and how would you tell them?
4. What does a high rollback rate tell you? *Hint:* Renames failed 6% of the time and 554 people watched a rename snap back; checking the name first would remove most of them. *Follow-up:* What rollback rate would make you switch to a pessimistic flow?
5. How do you reconcile server acknowledgements that arrive out of order? *Hint:* Tag each mutation with an id and a sequence number and apply confirms in order (challenge 1). *Follow-up:* What should a late acknowledgement for an older write do?
6. How do you keep screen reader announcements truthful? *Hint:* Announce the settled state through a polite live region, and announce rollbacks too. *Follow-up:* Would you announce the optimistic flip itself?
7. How do you move an optimistic create from a temporary id to the server id? *Hint:* Show it under a client id, swap in the server id on confirm and remap selection and order. *Follow-up:* How do you keep the DOM node stable across the swap?
8. How do you prevent a double submit while optimistic? *Hint:* Ignore the control while that operation is pending and make the server request idempotent with a key. *Follow-up:* Why is a client-side flag alone not enough?

## Red flags

- Optimistic delete without undo / error toast
- Confirming out-of-order without a merge strategy
- No snapshot, so "rollback" recomputes the wrong state
- Leaving the control enabled so rapid taps double-submit the same mutation

## Challenges

1. **`OrderedOptimisticQueue`**: out-of-order confirm without clobbering newer optimistic state.
2. **`OptimisticQueue`**: extend `confirm(id, { server, merge })` so a merge hook folds the server payload into local state.

```bash
npx vitest run --config vitest.challenges.config.ts 10-optimistic-ui
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-02/10-optimistic-ui).

## Go further

- [Chapter 08](../08-abort-races-and-stale/) races: generation-safe confirms
- [Chapter 09](../09-normalized-cache/) normalize entities before optimistic patches
