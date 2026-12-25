# 91 · Shared Agent State

> Level: L5 · Part 20 · Builds on: 88, 42, 57

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/91-shared-agent-state/). Bug cases on this topic: [Multi-Agent Handoffs Users Can Follow](https://frontendcasebook.com/multi-agent-handoff-ui/).
<!-- casebook:end -->

## The problem

A planning assistant and its user share one document: a list of tasks with budgets. While the agent works through a run, marking tasks done and moving budget between them, the user keeps editing the same list: adding a task near the top, deleting one, changing a budget. The agent's changes arrive as JSON Patch deltas written against the state the run started from, with paths like `/tasks/3/done`. In this chapter's 300 runs, applying those deltas as they come puts 441 of the agent's writes on the wrong task, because the user's inserts and deletes shifted the indexes, and silently overwrites 27 budget edits the user had just made. Taking the agent's final snapshot instead loses 418 of the user's 429 edits. And a patch that moves budget from one task to another, applied op by op, creates or destroys $540 when the second half fails.

## How it works

![Diagram: user edits, then agent deltas, then guarded patch](diagram.svg)

`episode` generates one run: a plan of 6 to 10 tasks, 3 to 6 agent intents (mark a task done, move budget between two tasks, add a follow-up task) and up to 3 user edits (insert a task, delete one, change a budget), interleaved in time. The agent never sees the user's edits during the run: in AG-UI, a run starts from the input's `state`, the client's last agreed value, and the agent's deltas are computed against it. The user's edits reach the agent in the next run's input. `applyPatch` applies RFC 6902 `add`, `remove`, `replace` and `test`, atomically by default.

**Four clients.** `play` runs each episode through one strategy and counts what went wrong:

- **Positional paths.** The agent writes `/tasks/3/done` meaning task t4. After the user inserts a task at the top, index 3 is t3. Writes land on the wrong task 441 times, with no error.
- **Positional paths with test ops.** `positionalPatch` with guards adds `test` operations before each write: `/tasks/3/id` must still be `"t4"`, and the budget must still be the value the agent read. A misplaced or stale write now fails the test, the whole patch is rejected, and the client warns, as AG-UI requires, and keeps its prior state, as it allows. No wrong writes, but 360 of the agent's changes are thrown away.
- **Agent snapshot at the end.** Simple and consistent, and it discards 418 user edits.
- **Keyed by id with test ops.** `keyed` stores tasks as `byId` plus an `order` array, and `keyedPatch` writes `/byId/t4/done`. An insert cannot shift that path. Only 86 changes are rejected, and every one is a real conflict: the user deleted that task or changed that budget, or the change built on an earlier one that was rejected. Those are the cases a person should see.

**Atomic patches.** `halfApplied` moves budget with two `replace` operations. When the user has deleted the target task, the second fails. An applier that keeps what applied changes the total by $540 across 27 failed moves; an atomic one leaves the document exactly as it was. AG-UI requires atomic application, a warning that says what failed, and adopting the next snapshot whatever was skipped before it.

**Snapshots and deltas.** `cadence` measures one long run of 300 changes to a 40-task plan. Sending the whole state after every change costs 1,207,207 bytes. Deltas alone cost 27,462 bytes, but a client that rejected one stays wrong for up to 299 more changes. A snapshot every 25 changes costs 77,185 bytes and bounds that to 24. When a client can rebase its own unsent edits over the agent's patch instead of rejecting either, it keeps both; that rebase is challenge 1. Computing a patch between two states, to send deltas instead of snapshots, is challenge 2.

## The code

- [`applyPatch`](shared-agent-state.ts): `add`, `remove`, `replace` and `test`, atomic or op by op
- [`episode`](shared-agent-state.ts): a run of agent intents and user edits on a shared plan
- [`positionalPatch`, `keyedPatch`, `keyed`, `tasksOf`](shared-agent-state.ts): the same intent as an index path or an id path, with or without `test` guards
- [`STRATEGIES`, `play`](shared-agent-state.ts): four clients, counting wrong writes, silent overwrites, rejections and lost edits
- [`halfApplied`, `total`, `cadence`](shared-agent-state.ts): atomicity, and the cost of snapshots against deltas

## Run it

```bash
npx tsx chapters/part-20/91-shared-agent-state/demo.ts
npx vitest run 91-shared-agent-state
```

<!-- demo-output:start -->
```text
MODEL: 300 agent runs on a shared task plan; the agent sends 1362 changes while the user makes 429 edits of their own during the runs
[1/3] The user edits while the agent is running
client                          agent writes on the wrong task  user edits silently overwritten  agent changes rejected (warned, kept)  user edits lost
------------------------------  ------------------------------  -------------------------------  -------------------------------------  ---------------
positional paths                441                             27                               19                                     0
positional paths with test ops  0                               0                                360                                    0
agent snapshot at the end       0                               0                                0                                      418
keyed by id with test ops       0                               0                                86                                     0
[2/3] A patch that fails halfway: moving budget to a task the user deleted
applier                                failed budget moves  budget created or destroyed
-------------------------------------  -------------------  ---------------------------
op by op, keeping what applied         27                   $540
atomic: all or nothing, warn and keep  27                   $0
[3/3] Snapshots or deltas: one long run of 300 agent changes on a 40-task plan
what the agent sends             bytes      changes a diverged client waits for a snapshot
-------------------------------  ---------  ----------------------------------------------
a snapshot after every change    1,207,207  0
deltas only                      27,462     299
deltas, and a snapshot every 25  77,185     24

RESULT: applying the agent's positional patches while the user edits puts 441 writes on the wrong task and silently overwrites 27 user edits; test ops turn those into 360 rejected changes, and keying state by id cuts rejections to 86, all of them real conflicts; adopting the agent's snapshot at the end loses 418 user edits.
        a non-atomic applier creates or destroys $540 of budget across 27 failed moves; an atomic one keeps the total.
        snapshots after every change send 1,207,207 bytes, deltas 27,462; a snapshot every 25 changes costs 77,185 and bounds how long a client that missed a delta stays wrong.
```
<!-- demo-output:end -->

## Trade-offs

Keying state by id is the cheapest fix, but it changes the state's shape, and every renderer must read `order` and `byId` instead of an array. `test` operations make conflicts visible instead of silent, at the price of rejected work the agent must redo in the next run. Rebasing the user's pending edits keeps both sides' work for most edits, but is real operational-transform code with its own edge cases (chapter 57); for rich shared documents, a CRDT is often simpler to get right. Freezing the shared state while the agent runs avoids all of this, and makes users wait. Snapshots are expensive but self-healing; deltas are cheap but trust that nothing was missed; periodic snapshots buy a bound on divergence for a fixed cost.

**Model limits:** the agent never reads the user's edits during a run, intents and edits are independent random choices, every run starts from a fresh plan, one user and one agent share the state, budgets are whole numbers, and bytes are JSON lengths without compression or transport framing.

## How it's done in production

- [AG-UI 1.0: state events](https://docs.ag-ui.com/spec/1.0/events/state) and [AG-UI: state management](https://docs.ag-ui.com/concepts/state): `STATE_SNAPSHOT`, `STATE_DELTA`, and state the agent and the application share
- [AG-UI 1.0: snapshots and deltas](https://docs.ag-ui.com/spec/1.0/basic/patterns/snapshots): atomic patches, failed `test` operations, warn and keep, and adopting the next snapshot
- [AG-UI 1.0: run input](https://docs.ag-ui.com/spec/1.0/basic/run-input): a run starts from the consumer's last agreed `state`, and deltas are computed against it
- [RFC 6902: JSON Patch](https://www.rfc-editor.org/rfc/rfc6902.html): the operations, `test`, and why application is all or nothing

## Interview angle

1. The user edits a list while the agent is patching it. What breaks? *Hint:* Index paths shift: 441 agent writes landed on the wrong task. *Follow-up:* How would you notice this in production?
2. How do `test` operations help? *Hint:* They turn a wrong or stale write into a failed patch, rejected atomically, instead of silent corruption. *Follow-up:* What should the UI do with a rejected change?
3. Why key shared state by id? *Hint:* An id path does not move when the list changes; rejections fell from 360 to 86, all of them real conflicts. *Follow-up:* What does keying cost the renderer?
4. Why must a patch apply atomically? *Hint:* Budget moves that half-applied created or destroyed $540 in total. *Follow-up:* What does AG-UI require when a patch fails?
5. Should the agent send snapshots or deltas? *Hint:* Snapshots cost 44 times the bytes here but heal any divergence; a snapshot every 25 deltas bounds divergence for about three times the delta cost. *Follow-up:* When should a producer send a snapshot unprompted?
6. Who owns the shared state between runs? *Hint:* In AG-UI the client sends it as the next run's input `state`, and the agent's deltas are computed against that. *Follow-up:* What if two tabs send different states?
7. How do you keep the user's edits made during a run? *Hint:* Keep them as pending ops and rebase them over the agent's patch, or send them as the next input. *Follow-up:* When is a CRDT the better tool (chapter 57)?
8. Should the UI let the user edit while the agent runs at all? *Hint:* Locking is simplest and frustrating; per-field locks, or showing what the agent is about to change, are middle grounds. *Follow-up:* How would you show the agent's pending changes?

## Red flags

- Agent patches with array index paths applied to state the user can edit
- Applying a patch op by op and keeping what succeeded
- Replacing the user's state with the agent's snapshot at the end of a run
- Ignoring a failed patch instead of warning, keeping, and resynchronising
- Deltas forever with no snapshot to recover from a missed one

## Challenges

1. **`rebase`**: move the user's unsent positional edits on `/tasks` past the agent's patch: shift indexes for the agent's inserts and removes, drop edits to tasks the agent removed, place the user's insert after the agent's at the same index, and account for the user's own earlier edits.
2. **`diff`**: compute a patch from one state to another: one operation per changed leaf, removed keys and added keys, arrays compared by index with extra elements removed from the end or added with `-`, and keys escaped as JSON Pointers.

```bash
npx vitest run --config vitest.challenges.config.ts 91-shared-agent-state
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-20/91-shared-agent-state).

## Go further

- [Chapter 88](../88-ag-ui-event-protocol/) (the AG-UI event protocol): `STATE_SNAPSHOT`, `STATE_DELTA` and the run lifecycle
- [Chapter 42](../../part-13/42-state-taxonomy-and-ownership/) (state taxonomy and ownership): who owns which state
- [Chapter 57](../../part-15/57-crdt-and-ot-basics/) (CRDT and OT basics): merging concurrent edits in general
- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync and conflicts): the same problem with the network in the middle
