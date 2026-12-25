# 15 · Undo / Redo

> Level: L4 · Part 3 · Builds on: 10

> Command history with coalesce so a typed word is one undo step.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/15-undo-redo/). Bug cases on this topic: [Undo Instead of "Are You Sure?"](https://frontendcasebook.com/undo-destructive-action/).
<!-- casebook:end -->

## The problem

Storing a full document snapshot per keystroke burns memory and makes Undo painful (one letter at a time). A **command** stack with **coalesce** merges adjacent typing in a time window; undo/redo must remain inverses.

## How it works

![Diagram: edit, then undo, then redo](diagram.svg)

- Each `Command` has `apply` / `invert` (and optional `coalesce`).
- `execute` pushes undo, clears redo.
- Within `coalesceWindowMs`, compatible commands merge.
- Stack `limit` drops oldest entries.

`undo` pops the top command and calls its `invert`, moving it to the redo stack. A new `execute` after an undo clears redo because the timeline forked, and coalescing merges only when commands report they are compatible and arrive inside the window.

Collaborative documents change what undo means. A shared stack would undo another person's edit, so editors keep a stack per user and undo only that user's changes, adjusted past what others did since; Yjs's `UndoManager`, for example, tracks only changes from chosen origins ([chapter 57](../../part-15/57-crdt-and-ot-basics/) covers the merge side). Browsers report the platform's undo command as a `beforeinput` event with `inputType` set to `historyUndo` or `historyRedo`, so an editor can route the shortcut and the Edit menu to its own stack.

The third comparison asks how much one undo should take back. `writing` produces 3003 keystrokes at about 8 a second, with a pause after each sentence and an occasional longer one, and `undoSteps` groups them four ways. Without coalescing, undoing a sentence took one press per character. A 500 ms window made 68 steps averaging 44.2 characters, up to 94: one press could remove a whole sentence. A 2 s window merged across sentence pauses into 32 steps of up to 335 characters, the end of one sentence and the four after it in one press. Breaking after each space or a 1 s pause gave 515 steps of 5.8 characters on average and never more than 9, roughly one word per undo.

## The code

- [`createHistoryStack`](undo-redo.ts)
- [`insertTextCommand`](undo-redo.ts): demo coalesce

## Run it

```bash
npx tsx chapters/part-03/15-undo-redo/demo.ts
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
[3/3] Writing 3,000 characters: what one undo takes back under each coalescing rule
coalescing                                               undo steps  mean characters per undo  most characters one undo removes
-------------------------------------------------------  ----------  ------------------------  --------------------------------
every keystroke                                          3003        1                         1
merge keys within 500 ms                                 68          44.2                      94
merge keys within 2 s                                    32          93.8                      335
merge within a word; break after a space or a 1 s pause  515         5.8                       9

RESULT: coalesced "hello" → undoDepth 1; 100 edits undo/redo match (len 100).
        Coalesced typing = 1 undo step; full undo/redo round-trip matches golden state.
        3003 keystrokes: 3003 undo steps uncoalesced; a 500 ms window 68 steps with up to 94 characters each; 2 s 32 with up to 335; word boundaries 515 with up to 9.
```
<!-- demo-output:end -->

## Trade-offs

| | Commands | Mementos |
|---|---|---|
| Memory | Store diffs/ops | Full snapshots |
| Invertibility | Must implement invert | Trivial restore |
| Collab | Needs OT/CRDT story | Restoring drops others' later edits |

Commands keep memory flat by storing operations instead of copies, but every edit type must implement a correct invert, and a wrong one corrupts the document on undo. Snapshots are trivial and fine for small documents; full copies become costly once the document is large or edits are frequent, unless versions share their unchanged parts as [ProseMirror's documents do](https://prosemirror.net/docs/guide/#doc.identity_and_persistence).

A time window alone ties undo size to typing speed, so fast typists lose whole sentences per press. Break steps on meaning as well, such as words, a change of cursor position or formatting, and keep the window only as an upper bound.

**Model limits:** commands on an in-memory document with a fixed coalescing window; it omits other users' concurrent edits, selection restore and persisting the history. The coalescing comparison types only forward, with no corrections, at invented speeds and pauses.

## How it's done in production

- ProseMirror [history module](https://prosemirror.net/docs/ref/#history): coalescing by time window and grouping into one undo event
- [prosemirror-history source](https://github.com/ProseMirror/prosemirror-history): a compact reference implementation to read after the chapter
- Figma Engineering [How Figma's multiplayer technology works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/#implementing-undo): why each undo rewrites the redo history, so redo does not overwrite what others did since

## Interview angle

1. How would you design undo for a text editor? *Hint:* Model each edit as a command with apply and invert, coalesce typing and bound the stack: typing "hello" became one undo step. *Follow-up:* What should end a coalesced step?
2. How long should the coalescing window be? *Hint:* Over 3003 keystrokes, 500 ms gave steps of up to 94 characters and 2 s up to 335, because a time window merges whatever a fast typist writes. *Follow-up:* What would a slow typist experience with the same window?
3. Why break undo steps at word boundaries? *Hint:* Breaking after each space or a 1 s pause gave 515 steps of about one word, never more than 9 characters. *Follow-up:* Which other events should end a step?
4. How do commands and snapshots compare on memory? *Hint:* Commands store small operations but each needs a correct invert; snapshots restore trivially but hold a whole document per step unless versions share unchanged parts. *Follow-up:* At what document size do snapshots stop being viable?
5. How do you undo a multi-step transaction as one step? *Hint:* Group commands between a begin and a commit so one undo reverts them all (challenge 1), and roll back if one throws. *Follow-up:* What if a command inside the transaction fails halfway?
6. Why do naive undo stacks fail in collaborative editing? *Hint:* A shared stack would undo other people's edits, so each user keeps their own stack adjusted past remote changes. *Follow-up:* Whose edit should an undo revert?
7. How should undo interact with optimistic server writes? *Hint:* Undoing an optimistic operation must also cancel or compensate the pending request, or client and server diverge. *Follow-up:* How does the rollback in chapter 10 interact with the undo stack?
8. How do you test that every command's inverse is correct? *Hint:* Apply then invert must restore the exact prior state; the demo undid 100 edits to empty and redid them to the same 100 characters. *Follow-up:* How would a property test generate the command sequences?

## Red flags

- Full document copy per key
- No coalesce window
- Broken redo after new execute
- Unbounded stack

## Challenges

1. **`createHistoryStack`**: add `beginTransaction()` and `commitTransaction()` so several `insertTextCommand`s undo as one step.
2. **`createBranchingHistory`**: add `undoSelective(index)` that removes a middle command and rebuilds the linear history.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/15-undo-redo).

## Go further

- OT/CRDT primers
- [Chapter 10](../../part-02/10-optimistic-ui/) optimistic UI composition
