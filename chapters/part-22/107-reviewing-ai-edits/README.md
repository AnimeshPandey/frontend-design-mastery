# 107 · Reviewing AI Edits

> Level: L5 · Part 22 · Builds on: 15, 57, 58

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/107-reviewing-ai-edits/). Bug cases on this topic: [Socratic Debug Coach (Don't Paste Yet)](https://frontendcasebook.com/debug-coach-socratic/), [Paste Error, Zero Learning (Anti-pattern)](https://frontendcasebook.com/paste-error-without-learning/).
<!-- casebook:end -->

## The problem

An editor lets a model change the open file: the person asks for a change, the model writes it, and the editor shows it as a diff to accept or reject. Each edit touches 1-6 places in a file of 120-600 lines and takes 4-40 seconds to generate, and people do not stop typing while they wait. Over 1,000 edits they made 2,635 changes of their own while the model was writing.

The first version got three things wrong:

- **It replaced the whole file with the model's version.** Every one of the 2,635 edits the person made while waiting disappeared when the model's file arrived.
- **It asked the model for a diff with line numbers.** Models are poor at counting lines, and the person's typing moved lines anyway: 1,146 of 3,309 hunks landed on the wrong lines, and 58.8% of edits had a hunk that did not apply at all.
- **It offered only "accept all" or "reject all".** When 15% of hunks were not what the person wanted, accepting kept 115.2 unwanted hunks per 1,000 and rejecting threw away 43.8 wanted ones.

Applying and reviewing an AI edit is the collaborative-editing problem from chapters 57 and 58, with a fast, confident and sometimes careless collaborator.

## How it works

![Diagram: merge from the base, then anchored hunks, then accept hunk by hunk](diagram.svg)

**Apply from the version the model read.** `applying` runs `apply` on 1,000 edits from `aiEdits` while the person types, four ways:

- **Replacing the whole file** loses all 2,635 of the person's edits.
- **Patching by line number** puts 1,146 hunks on the wrong lines when inserts and deletes above them shift their lines, and overwrites 236 edits the person made inside a hunk.
- **Searching for each hunk's text and replacing it**, the way editor tools that replace an exact, unique string work, never lands in the wrong place and loses nothing. It fails 627 times: when the person touched the hunk or a line next to it, or the text is not unique in the file. Aider's search and replace blocks take the first match instead of failing.
- **A three-way merge from the version the model read** applies every hunk the person did not touch, loses nothing and shows 351 conflicts, one for each hunk the person edited inside. This is `git merge-file`: the base is the file the model read, one side is the model's version, the other is the file now.

The editor has to keep the version the model read. Without it, "what changed since" cannot be answered.

**Ask for a format the model gets right.** `format` writes the same 1,000 edits four ways, at 60 tokens a second:

- **Rewriting the whole file** is the most reliable for a model, which has likely seen more whole files than diffs, but takes 3,587 tokens and 59.8 s, and 3.4% of rewrites silently drop code ("rest of file unchanged").
- **Speculative edits** use the original file as the draft and let the model confirm unchanged text faster than it writes; the model assumes 13x, which gives 7.4 s. Cursor reported about 1,000 tokens a second this way, about 13x faster than plain inference with Llama-3-70b. A check that the rewrite did not drop lines catches the elisions.
- **Search and replace blocks** take 461 tokens and 7.7 s; 13.6% of edits have a block whose text does not match exactly and needs a retry, fewer with whitespace-tolerant matching.
- **Unified diffs with line numbers** need a retry for 58.8% of edits. Aider and Cursor both dropped line numbers for this reason.

**Let people accept hunk by hunk.** `review` gives 1,000 changes of 1-12 hunks to a person who notices an unwanted hunk 60% of the time when skimming a whole change and 90% when reading hunk by hunk:

- **Accepting or rejecting the whole change** keeps 115.2 unwanted hunks per 1,000 and throws away 43.8 wanted ones, in 21.1 s a change.
- **Accepting or rejecting each hunk** keeps 12.7 and throws away 0.0, in 32.7 s. The extra 11.6 s buys 102.5 fewer unwanted hunks per 1,000; keyboard shortcuts for next hunk, accept and reject keep it fast.

## The code

- [`aiEdits`, `APPLY`, `apply`, `applying`](reviewing-ai-edits.ts): applying an edit while the person keeps typing
- [`FORMATS`, `format`](reviewing-ai-edits.ts): what the model writes, how long it takes and how often it fails
- [`changes`, `REVIEW`, `review`](reviewing-ai-edits.ts): reviewing a change whole or hunk by hunk

## Run it

```bash
npx tsx chapters/part-22/107-reviewing-ai-edits/demo.ts
npx vitest run 107-reviewing-ai-edits
```

<!-- demo-output:start -->
```text
MODEL: an editor where a model edits files of 120-600 lines in 1-6 hunks; it writes 60 tokens a second, and the person keeps typing while it does
[1/3] 1,000 AI edits that take 4-40 seconds to generate; the person makes an edit every 3-12 seconds, 30% of them near a hunk
how the edit is applied                          the person's edits lost  hunks applied to the wrong lines  hunks that failed to apply  conflicts shown to the person
-----------------------------------------------  -----------------------  --------------------------------  --------------------------  -----------------------------
replace the whole file                           2635 of 2635             0                                 0                           0
patch by line number                             236 of 2635              1146                              0                           0
search for the hunk's text and replace it        0 of 2635                0                                 627                         0
three-way merge from the version the model read  0 of 2635                0                                 0                           351
[2/3] How the model writes the same 1,000 edits; speculative edits verify unchanged text 13x faster than writing it
what the model writes                      tokens per edit  seconds per edit  edits that needed a retry  edits that dropped code silently
-----------------------------------------  ---------------  ----------------  -------------------------  --------------------------------
rewrite the whole file                     3587             59.8              0.0%                       3.4%
rewrite the whole file, speculative edits  3587             7.4               0.0%                       3.4%
search and replace blocks                  461              7.7               13.6%                      0.0%
unified diff with line numbers             527              8.8               58.8%                      0.0%
[3/3] Reviewing 1,000 changes of 1-12 hunks; 15% of hunks are not what the person wanted
how the person reviews             unwanted hunks kept, per 1,000  wanted hunks thrown away, per 1,000  seconds per change
---------------------------------  ------------------------------  -----------------------------------  ------------------
accept or reject the whole change  115.2                           43.8                                 21.1
accept or reject each hunk         12.7                            0.0                                  32.7

RESULT: replacing the whole file lost all 2635 edits the person made while the model wrote; patching by line number put 1146 of 3309 hunks on the wrong lines; searching for each hunk's text failed 627 times; a three-way merge from the version the model read lost nothing and showed 351 conflicts
        rewriting the whole file took 59.8 s an edit, 7.4 s with speculative edits; search and replace blocks took 7.7 s with 13.6% retried, and diffs with line numbers 58.8%
        accepting or rejecting whole changes kept 115.2 unwanted hunks per 1,000 and threw away 43.8 wanted ones; reviewing hunk by hunk kept 12.7 and threw away 0.0, for 32.7 s a change instead of 21.1 s
```
<!-- demo-output:end -->
## Trade-offs

A three-way merge needs the editor to keep the version each request started from, and it shows conflicts people must resolve; locking the file while the model writes avoids them but stops people working. Search-and-replace edits that need a unique match fail rather than guess, so the app must retry with more context or fall back to a merge. Whole-file rewrites are what models do best, but they cost tokens, take time unless the provider supports speculative decoding, and need a check for dropped code. Hunk-by-hunk review is slower; for large changes, grouping hunks by function or file keeps it manageable.

**Model limits:** the person's edits are single-line inserts, deletes or changes; a hunk conflicts only when the person edited inside it; failure and elision rates are fixed per format and illustrative; 10 tokens a line; one speed for every model; review accuracy fixed at 60% for skimming and 90% for reading hunk by hunk.

## How it's done in production

- [Cursor: editing files at 1,000 tokens a second](https://cursor.com/blog/instant-apply): full-file rewrites with speculative edits, and why diffs and line numbers are hard for models
- [Aider: edit formats](https://aider.chat/docs/more/edit-formats.html): whole files, search and replace blocks, unified diffs, and an architect model that plans while an editor model writes
- [Aider: unified diffs](https://aider.chat/docs/unified-diffs.html): fewer lazy edits, and hunks applied without line numbers
- [Anthropic: text editor tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/text-editor-tool): replacing an exact string that must appear exactly once
- [VS Code: review and revert agent changes](https://code.visualstudio.com/docs/agents/run/review-code-edits): keeping or undoing each change
- [git merge-file](https://git-scm.com/docs/git-merge-file) and [a formal investigation of diff3](https://www.cis.upenn.edu/~bcpierce/papers/diff3-short.pdf): three-way merge, and where it surprises
- [Myers: an O(ND) difference algorithm](http://www.xmailserver.org/diff2.pdf): the algorithm behind GNU diff and git's default diff

## Interview angle

1. What happens if you apply a model's edit by replacing the file? *Hint:* Every edit the person made while it generated is lost: 2,635 of 2,635. *Follow-up:* When is replacing the file acceptable?
2. Why are line-number patches fragile? *Hint:* Any insert or delete above a hunk moves it; 1,146 of 3,309 hunks landed on the wrong lines, and models miscount. *Follow-up:* What would you anchor on instead?
3. How would you apply a model's edit while the person keeps typing? *Hint:* A three-way merge from the version the model read: nothing lost, 351 conflicts. *Follow-up:* What must the editor store to make that possible?
4. When should a search-and-replace edit fail instead of guessing? *Hint:* When the text is missing or appears more than once; it failed 627 times but never landed in the wrong place. *Follow-up:* What does the app do after a failure?
5. Why do some editors have the model rewrite the whole file? *Hint:* Models are better at files than diffs; speculative edits cut 59.8 s to 7.4 s. *Follow-up:* How do you catch a rewrite that dropped code?
6. How would you design the review step? *Hint:* Accept or reject each hunk: 12.7 unwanted hunks kept per 1,000 instead of 115.2. *Follow-up:* What keyboard flow keeps that fast?
7. How do undo and AI edits interact? *Hint:* An accepted edit should be one undo step, and a partial accept one step per hunk. *Follow-up:* What if the person typed between accepting two hunks?
8. How would you show an edit that is still streaming? *Hint:* Render hunks as they complete, against the version the model read, and keep them out of the file until accepted. *Follow-up:* What if the person edits a line a pending hunk covers?

## Red flags

- Writing the model's output over the file without a base version
- Line-number diffs from the model applied as they are
- Search and replace that applies to the first match when the text is not unique
- Only "accept all" and "reject all"
- No check that a whole-file rewrite kept the lines it did not mean to change
- An accepted AI edit that takes many undo steps to remove

## Challenges

1. **`diffHunks`**: compute a minimal line diff from the old lines to the new ones, as hunks of `{ at, remove, insert }` in the old lines' positions. Patching the old lines from the last hunk to the first must give the new lines, the total of removed and inserted lines must be the fewest possible, and consecutive changes form one hunk, so hunks are separated by at least one unchanged line.
2. **`merge3`**: merge `mine` and `theirs`, both edited from `base`. Hunks from the two sides overlap when their base ranges intersect or start at the same line, and hunks that overlap, directly or through another hunk, form one region. A region changed by one side takes that side's lines; changed the same way by both, those lines once; otherwise it is a conflict, written as `<<<<<<< mine`, mine's lines, `=======`, theirs' lines, `>>>>>>> theirs`. Return the lines and the number of conflicts.

```bash
npx vitest run --config vitest.challenges.config.ts 107-reviewing-ai-edits
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/107-reviewing-ai-edits).

## Go further

- [Chapter 57](../../part-15/57-crdt-and-ot-basics/) (CRDT and OT basics): merging edits without a central merge step
- [Chapter 58](../../part-15/58-rich-text-document-model/) (the rich text document model): positions, steps and step maps in an editor
- [Chapter 15](../../part-03/15-undo-redo/) (undo and redo): making an accepted edit one step
- [Neil Fraser: diff strategies](https://neil.fraser.name/writing/diff/): speedups and clean-ups that make diffs readable
