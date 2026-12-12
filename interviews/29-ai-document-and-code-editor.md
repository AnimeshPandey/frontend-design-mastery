# Interview 29 · Design an AI editor for documents and code

> 45-minute frontend system design mock. Level: L6. Chapters: 105, 107, 113.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Files or documents, edit sizes, collaboration, review, undo, models, latency |
| Estimate | 5 | File sizes, edits per hour, tokens per edit, generation time, hunks per edit |
| API and client model | 5 | Edit request, stream, apply and feedback endpoints; client document, base and pending-edit state |
| Component tree | 10 | Editor, prompt bar, inline diff, hunk controls, change list, history |
| Deep dives | 15 | Applying edits while people type, the edit format, hunk review, context and caching, releasing prompt changes |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. What is edited? → Code files and long documents, from one line to a whole file.
2. How big are files? → Most are 100-600 lines; some are thousands.
3. Who triggers edits? → The person, from a prompt bar or a selection; an agent mode makes edits across several files.
4. Does the person keep typing? → Yes; generation takes 4-40 seconds and people do not wait.
5. Is the document shared? → Documents can have several editors at once; code is in a local workspace.
6. How are edits reviewed? → Shown inline as a diff; the person accepts or rejects them.
7. What about undo? → An accepted edit should undo in one step.
8. Which models? → A large model plans, a fast model applies edits; both change several times a year.
9. How fast? → The first change should appear within 2 seconds.
10. What is logged? → Which prompt and model produced each edit, and whether it was kept.

## Client-cost estimate

- **Files:** 600 lines is about 6,000 tokens; rewriting it at 60 tokens a second takes over a minute without speculative edits.
- **Edits:** an active user makes 20-40 edit requests an hour, each 1-6 hunks.
- **Typing:** a person makes an edit every few seconds while waiting; a third land near the lines the model is changing.
- **Diffs:** a minimal line diff over 600 lines is cheap; diffing on every keystroke while an edit streams is not, so it runs when hunks complete.
- **Context:** the open file, related files and recent edits; the stable part should be cached.

## API and client model

- `POST /edits` takes the instruction, selection, file contents hash and context references, and returns an edit id.
- `GET /edits/{id}/events` streams the edit: plan text, then hunks or the rewritten file, then a final event with usage.
- `POST /edits/{id}/outcome` records which hunks were accepted, rejected or changed by the person.
- `GET /prompts/active?feature=edit` returns the prompt version and model snapshot behind a flag.
- Client state: the document, the base version the model read (kept per edit), pending edits with hunks and their status, the undo stack, and the merge result per pending edit.

## Component tree

```text
EditorShell (file, collaborators, prompt version)
  PromptBar (instruction, selection scope, model choice)
  Editor (document; decorations for pending hunks)
    InlineDiff (removed and added lines per hunk; conflict markers)
    HunkControls (accept, reject, edit; keyboard next and previous)
  ChangeList (all pending hunks across files, accept all, reject all)
  EditHistory (accepted edits with prompt and model versions; undo per edit)
```

## Deep dives

- [107 reviewing AI edits](../chapters/part-22/107-reviewing-ai-edits/): replacing the whole file lost all 2635 edits the person made while the model wrote, patching by line number put 1146 of 3309 hunks on the wrong lines, and a three-way merge from the version the model read lost nothing and showed 351 conflicts; speculative edits cut a whole-file rewrite from 59.8 s to 7.4 s, and diffs with line numbers needed a retry 58.8% of the time; reviewing hunk by hunk kept 12.7 unwanted hunks per 1,000 instead of 115.2. So the client keeps the base each edit started from, applies edits with a three-way merge, asks for whole files or search and replace blocks, and reviews hunk by hunk.
- [105 context engineering and prompt caching](../chapters/part-22/105-context-engineering-and-prompt-caching/): a stable prefix read 75.4% from the cache, and clearing old tool results in batches read 92.4% and cost $1.99 a run instead of $4.99 when clearing every step. So instructions and file context form a stable prefix, and agent mode clears old tool output in batches.
- [113 releasing prompt and model changes](../chapters/part-22/113-releasing-prompt-and-model-changes/): looking at 10 examples shipped 163 of 280 harmful changes while 400 shipped 22; a generic judge had a kappa of 0.37 and one with labelled examples and one criterion per call 0.82; a canary watching each slice rolled back in 6 hours and hit 1,710 sessions. So prompt and model changes are evaluated on hundreds of recorded edits with a calibrated judge and released behind a flag to a canary.

## Accessibility and security

Pending hunks are announced with their line range and a summary, and every hunk control works from the keyboard; the change list gives screen reader users a linear view of all pending changes. Colour is never the only signal for added and removed lines. Edits from the model are text until accepted: nothing runs, and in agent mode commands that run code need approval. Context sent to the model excludes files the workspace marks as secret, and logs keep prompt and model versions, not file contents, unless the person opts in.

## Wrap

Keep the base each edit started from and apply with a three-way merge; ask for formats models get right and verify rewrites did not drop code; review hunk by hunk with undo per edit; cache a stable prefix; and release prompt and model changes with paired evaluation, a calibrated judge and sliced canaries. Watch edit acceptance rate, conflicts per edit, time to first hunk, retries per format, and acceptance by language and file type.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Shows edits as an inline diff with accept and reject per hunk, from the keyboard.
- **Senior:** Explains why line-number patches fail while the person types.
- **Senior:** Makes an accepted edit one undo step.
- **Staff:** Designs the apply pipeline: base versions, three-way merge, conflicts, and what happens when a hunk fails.
- **Staff:** Chooses the edit format and the model split, and measures retries and dropped code.
- **Staff:** Defines the evaluation set for edits and how each prompt change is gated.
- **Principal:** Decides how agent mode edits many files and how far it may go without asking.
- **Principal:** Sets the policy for what code and documents may be sent to which models.
- **Principal:** Plans model upgrades as releases: pinned snapshots, staged rollout and rollback.

## Red flags

- Writing the model's output over the file
- Applying line-number diffs as they are
- Only "accept all" and "reject all"
- No record of which prompt and model made an edit
- Prompt changes judged by trying a few examples
- Sending secrets in the context because they were in the open folder

## Follow-ups

1. How would two people and the model edit the same document at once?
2. What do you show when a hunk conflicts with the person's own change?
3. How do you stream a whole-file rewrite so the person sees progress?
4. How would you measure whether edits are getting better over time?
5. What changes for a 10,000-line file?
6. How would you let teams add their own instructions without breaking the cache?
