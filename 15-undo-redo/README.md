# 15 · Undo / Redo

> Command history with coalesce so a typed word is one undo step.

## The problem

Storing a full document snapshot per keystroke burns memory and makes Undo painful (one letter at a time). A **command** stack with **coalesce** merges adjacent typing in a time window; undo/redo must remain inverses.

## How it works

![Diagram](../assets/15-undo-redo.svg)

- Each `Command` has `apply` / `invert` (and optional `coalesce`).
- `execute` pushes undo, clears redo.
- Within `coalesceWindowMs`, compatible commands merge.
- Stack `limit` drops oldest entries.

## The code

- [`createHistoryStack`](undo-redo.ts)
- [`insertTextCommand`](undo-redo.ts) — demo coalesce

## Run it

```bash
npx tsx 15-undo-redo/demo.ts
npx vitest run 15-undo-redo
```

<!-- demo-output:start -->
```text
SIMULATION: coalesced typing + 100-edit undo/redo round-trip
[1/3] Coalesce a word into one undo step
metric                   value
-----------------------  -----
chars typed              5    
undo depth after typing  1    
text                     hello
[2/3] 100 edits: undo to empty, redo to end
checkpoint       text length
---------------  -----------
after 100 edits  100        
after undo-all   0          
after redo-all   100        
[3/3] What the numbers mean
  Coalesce collapses keystrokes in a window; history still invertibly restores state.

RESULT: coalesced "hello" → undoDepth 1; 100 edits undo/redo match (len 100).
        Coalesced typing = 1 undo step; full undo/redo round-trip matches golden state.
```
<!-- demo-output:end -->

## Trade-offs

| | Commands | Mementos |
|---|---|---|
| Memory | Store diffs/ops | Full snapshots |
| Invertibility | Must implement invert | Trivial restore |
| Collab | Needs OT/CRDT story | Same |

## How it's done in production

- ProseMirror history plugin
- Figma undo engineering talks
- Transactional multi-step edits

## Interview angle

1. Design undo for a text editor. *Follow-up:* Coalesce typing.
2. Command vs memento — memory.
3. Multi-step transaction undo.
4. Collaborative editing — why naive stacks fail.
5. Undo across async optimistic ops.
6. Persist undo stack? Privacy?
7. Selective / non-linear undo.
8. Testing inverse correctness.

## Red flags

- Full document copy per key
- No coalesce window
- Broken redo after new execute
- Unbounded stack

## Challenges

1. **Transactions** — multi-command as one undo step.
2. **`createBranchingHistory`** — selective undo.

## Go further

- OT/CRDT primers
- Chapter 10 optimistic UI composition
