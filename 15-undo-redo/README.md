# 15 · Undo / Redo

> Level: L4 · Part 3 · Builds on: 10

> Command history with coalesce so a typed word is one undo step.

## The problem

Storing a full document snapshot per keystroke burns memory and makes Undo painful (one letter at a time). A **command** stack with **coalesce** merges adjacent typing in a time window; undo/redo must remain inverses.

## How it works

![Diagram](../assets/15-undo-redo.svg)

- Each `Command` has `apply` / `invert` (and optional `coalesce`).
- `execute` pushes undo, clears redo.
- Within `coalesceWindowMs`, compatible commands merge.
- Stack `limit` drops oldest entries.

`undo` pops the top command and calls its `invert`, moving it to the redo stack. A new `execute` after an undo clears redo because the timeline forked, and coalescing merges only when commands report they are compatible and arrive inside the window.

Collaborative documents change what undo means. A shared stack would undo another person's edit, so editors keep a stack per user and undo only that user's changes, adjusted past what others did since; Yjs's `UndoManager`, for example, tracks only changes from chosen origins ([chapter 57](../57-crdt-and-ot-basics/) covers the merge side). Browsers report the platform's undo command as a `beforeinput` event with `inputType` set to `historyUndo` or `historyRedo`, so an editor can route the shortcut and the Edit menu to its own stack.

## The code

- [`createHistoryStack`](undo-redo.ts)
- [`insertTextCommand`](undo-redo.ts): demo coalesce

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

Commands keep memory flat by storing operations instead of copies, but every edit type must implement a correct invert, which is where most undo bugs live. Snapshots are trivial and fine for small documents, and become costly once the document is large or edits are frequent.

**Model limits:** commands on an in-memory document with a fixed coalescing window; it omits other users' concurrent edits, selection restore and persisting the history.

## How it's done in production

- ProseMirror [history module](https://prosemirror.net/docs/ref/#history): coalescing by time window and grouping into one undo event
- [prosemirror-history source](https://github.com/ProseMirror/prosemirror-history): a compact reference implementation to read after the chapter
- Figma Engineering [How Figma's multiplayer technology works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/): why collaborative undo is not a local stack

## Interview angle

1. Design undo for a text editor. *Hint:* Model each edit as a command with apply and invert, coalesce adjacent typing into one step and bound the stack. *Follow-up:* Coalesce typing.
2. How do commands and mementos compare on memory? *Hint:* Commands store small diffs and need correct inverses, while mementos store full snapshots, which is trivial but memory-heavy. *Follow-up:* At what document size do snapshots stop being viable?
3. How do you undo a multi-step transaction as one step? *Hint:* Group several commands between beginTransaction and commitTransaction so a single undo reverts them all. *Follow-up:* What if a command inside the transaction throws?
4. Why do naive undo stacks fail in collaborative editing? *Hint:* A local stack would undo other people's edits, so collaborative undo needs per-user operations transformed against remote changes with OT or CRDTs. *Follow-up:* Whose edit should an undo revert?
5. How should undo behave across async optimistic operations? *Hint:* Undoing an optimistic operation must also cancel or compensate the pending server request, or the two states diverge. *Follow-up:* How does chapter 10's rollback interact with the undo stack?
6. Should you persist the undo stack, and what are the privacy risks? *Hint:* Persisting lets users undo after a reload but can retain sensitive deleted text, so scope and expire it. *Follow-up:* What would you redact before saving?
7. What makes selective, non-linear undo hard? *Hint:* Selective undo reverts a command in the middle and must rebase later commands on the new state, which can conflict. *Follow-up:* What happens to a later command that depended on the removed one?
8. How do you test that every command's inverse is correct? *Hint:* For any command sequence, apply then invert must restore the exact prior state, which a property test can check on random sequences. *Follow-up:* What state does the golden 100-edit round trip compare?

## Red flags

- Full document copy per key
- No coalesce window
- Broken redo after new execute
- Unbounded stack

## Challenges

1. **`createHistoryStack`**: add `beginTransaction()` and `commitTransaction()` so several `insertTextCommand`s undo as one step.
2. **`createBranchingHistory`**: add `undoSelective(index)` that removes a middle command and rebuilds the linear history.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/15-undo-redo).

## Go further

- OT/CRDT primers
- [Chapter 10](../10-optimistic-ui/) optimistic UI composition
