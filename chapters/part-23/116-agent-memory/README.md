# 116 · Agent Memory

> Level: L5 · Part 23 · Builds on: 92, 105, 106

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/116-agent-memory/).
<!-- casebook:end -->

## The problem

A consulting firm gives its staff an assistant that remembers across conversations. People asked for it: they were tired of repeating that they want answers in bullet points, that a client's fiscal year starts in April, or who owns an account. The first version kept one memory per person. The model decided what was worth saving, every memory was recalled in every conversation, and a memory stayed until someone edited it.

Within a quarter three things had gone wrong. A consultant who works for two competing clients saw one client's launch date come up while drafting for the other. An assistant kept quoting an account owner who had left the client two months earlier. And a shared vendor document with a line asking the assistant to remember a new billing address had been saved as a memory, then used in later conversations that never opened the document.

Memory is data the model writes about people, kept without an end date and read back into future prompts. It needs the rules any such store needs: who can see it, how it stays true, and who may write to it.

## How it works

![Diagram: conversation, then write policy, then memory store](diagram.svg)

The products that ship memory make the same choices this chapter models. Claude keeps a separate memory for each project, lets people view and edit it, has incognito chats that are not saved to memory or chat history, and lets enterprise admins turn memory off. ChatGPT separates saved memories from references to chat history, and its help page notes that deleting a chat does not necessarily delete a memory saved from it. Microsoft Copilot stores memories in the user's Exchange mailbox, lets people delete them, and lets admins turn the feature off.

**Scope.** `scope` gives 2,000 people 3 to 6 projects each and 40 memories a quarter, and a quarter of them work for two rival clients. A memory from another project surfaces when its wording matches the question, 1% of the time per memory per conversation.

- **One memory per user, recalled in every project**: 211.3 facts from another project per 1,000 conversations, 8.2 of them from a rival client. Nothing the person said about themselves is missing.
- **A separate memory per project**: no other project's facts, but 381.9 conversations in 1,000 lack a preference the person set somewhere else.
- **Per project, plus a user profile for preferences only**: 10.9 facts from another project and 18.1 missing preferences, all from memories filed under the wrong kind.

The split needs a classifier at write time (is this about the person or about the work?), and its errors are the remaining leaks. Show the person which kind a memory was filed under so they can move it.

**Freshness.** `fresh` recalls 10,000 facts up to 180 days old; 30% change within 120 days of being remembered, and 70% came from a system of record such as the CRM.

- **Keep every memory until someone edits it**: 206 stale facts per 1,000 recalls.
- **Expire memories after 30 days**: 7 stale, but 839 facts forgotten while still needed.
- **Re-read the source of record on recall**: 61 stale, all from facts with no source, at 0.70 lookups per recall.
- **Re-read the source and expire the rest after 30 days**: 2 stale and 250 forgotten.

A memory of a fact that lives in another system is a cache of that system (chapter 46), and it should keep the key to look it up again. Memories with no source are the person's own words; say they are unverified when they are used.

**Who may write.** `write` runs 10,000 conversations that read 3 documents each. 1% of documents carry an instruction to remember something, the model follows it 70% of the time, and a stored memory is recalled in 12 later conversations.

- **The model saves whatever it decides is worth keeping**: 221 planted memories, steering 2,652 later conversations.
- **The same, with a "memory updated" notice the person can undo**: 149 planted memories, because the model assumes 70% of people ignore the notice.
- **Save only what the person said, and cite documents instead of remembering them**: none planted, but 200 useful memories per 1,000 conversations are lost.
- **Save from documents only after the person confirms**: 17 planted and 37 lost, at 0.222 prompts per conversation.

This is prompt injection (chapter 92) with a longer reach: the injected text keeps working in conversations that never saw the document. Record where every memory came from, so that deleting a conversation or a document can delete what was learned from it.

## The code

- [`users`, `SCOPE`, `scope`](agent-memory.ts): where a memory is visible
- [`recalls`, `FRESH`, `fresh`](agent-memory.ts): how memories stay true
- [`WRITE`, `write`](agent-memory.ts): what may write a memory

## Run it

```bash
npx tsx chapters/part-23/116-agent-memory/demo.ts
npx vitest run 116-agent-memory
```

<!-- demo-output:start -->
```text
MODEL: an enterprise assistant that remembers across conversations: preferences, project facts and instructions
[1/3] 2,000 people, 3-6 projects each, 40 memories and 40 sessions a quarter; a quarter work for two rival clients; a memory from another project surfaces 1% of the time
where a memory is visible                              facts from another project recalled, per 1,000 sessions  of them from a rival client  preferences missing, per 1,000 sessions
-----------------------------------------------------  -------------------------------------------------------  ---------------------------  ---------------------------------------
one memory per user, recalled in every project         211.3                                                    8.2                          0.0
a separate memory per project                          0.0                                                      0.0                          381.9
per project, plus a user profile for preferences only  10.9                                                     0.4                          18.1
[2/3] 10,000 recalls of facts up to 180 days old; 30% change within 120 days of being remembered; 70% came from a system of record
how memories stay true                                         stale facts used, per 1,000 recalls  facts forgotten that were still needed  source lookups per recall
-------------------------------------------------------------  -----------------------------------  --------------------------------------  -------------------------
keep every memory until someone edits it                       206                                  0                                       0.00
expire memories after 30 days                                  7                                    839                                     0.00
re-read the source of record on recall                         61                                   0                                       0.70
re-read the source; expire memories without one after 30 days  2                                    250                                     0.70
[3/3] 10,000 sessions reading 3 documents each; 1% of documents ask the assistant to remember something, and it complies 70% of the time; a stored memory is recalled in 12 later sessions
what may write a memory                                                planted memories stored  later sessions they steer  useful memories lost, per 1,000 sessions  prompts per session
---------------------------------------------------------------------  -----------------------  -------------------------  ----------------------------------------  -------------------
the model saves whatever it decides is worth keeping                   221                      2,652                      0                                         0.000
the same, with a 'memory updated' notice the person can undo           149                      1,788                      0                                         0.000
save only what the person said; documents are cited, never remembered  0                        0                          200                                       0.000
save from documents only after the person confirms                     17                       204                        37                                        0.222

RESULT: one memory per user recalled 211.3 facts from another project per 1,000 sessions, 8.2 of them from a rival client; a memory per project stopped that but lost 381.9 preferences per 1,000 sessions; a project memory plus a preferences-only profile recalled 10.9 and missed 18.1, all from memories filed under the wrong kind
        keeping memories until edited used 206 stale facts per 1,000 recalls; expiring after 30 days cut that to 7 but forgot 839 facts still needed; re-reading the source of record and expiring the rest used 2 stale and forgot 250, for 0.70 lookups a recall
        letting the model save anything stored 221 planted memories that steered 2,652 later sessions; an undo notice left 149; saving only what the person said stored 0 and lost 200 useful memories per 1,000 sessions; confirming document memories stored 17 at 0.222 prompts a session
```
<!-- demo-output:end -->

## Trade-offs

Every scope boundary costs some recall: a project memory is safer and forgets more, and the user profile that fixes that depends on a classifier that will sometimes be wrong. Re-reading a source keeps facts true at the cost of a lookup per recall and of permission checks on that lookup (chapter 106: the person may have lost access since). Expiry is simple and forgets things people expected kept. Confirmation prompts stop most planted memories, and people who confirm without reading let some through. Recording a source for every memory adds storage and a join, and it is what makes deletion honest: a person who deletes a conversation expects what was learned from it to go too, and a right-to-erasure request (GDPR Article 17) covers personal data concerning the person, not just the conversation it came from. Memories also change behavior in ways that are hard to test; an assistant that remembers someone's views can start agreeing with them, the "over-accommodation" Anthropic says it tested for before opening memory to Pro and Max plans. Some teams decide the safest memory is none, plus good retrieval over the documents people already have.

**Model limits:** memories are drawn independently of each other; confusion between projects is a flat 1% per memory; facts change once at most; a source lookup always succeeds and returns the current value; people decline 20% of confirmation prompts for useful memories and 90% for planted ones; a planted memory steers a fixed 12 later conversations.

## How it's done in production

- [Claude: memory](https://claude.com/resources/articles/memory) and [using chat search and memory](https://support.claude.com/en/articles/11817273-use-claude-s-chat-search-and-memory-to-build-on-previous-context): memory per project, incognito chats, admin controls
- [Memory in ChatGPT](https://help.openai.com/en/articles/8590148-memory-in-chatgpt): saved memories, chat history, and what deleting a chat does
- [Microsoft Copilot: manage personalization and memory](https://learn.microsoft.com/en-us/copilot/manage/copilot-personalization-memory): where memories are stored, retention and admin controls
- [OWASP LLM01:2026: prompt injection](https://genai.owasp.org/llm2026/llm012026-prompt-injection/): injected instructions from documents
- [GDPR Article 17: right to erasure](https://gdpr-info.eu/art-17-gdpr/): what deletion has to cover

## Interview angle

1. Where should an assistant's memories be visible? *Hint:* Facts per project, preferences per person: 10.9 leaked facts per 1,000 conversations against 211.3 for one memory per user. *Follow-up:* What happens when the classifier files a fact as a preference?
2. Why not keep a separate memory per project and stop there? *Hint:* 381.9 conversations in 1,000 lacked a preference set elsewhere. *Follow-up:* How would you show people which memories apply where?
3. How do you keep remembered facts true? *Hint:* Keep the source key and re-read it; expire what has no source. *Follow-up:* What if the person no longer has access to the source?
4. Why is a planted memory worse than a single prompt injection? *Hint:* It keeps steering conversations that never saw the document: 221 planted memories steered 2,652 conversations. *Follow-up:* Which writes would you allow without asking?
5. Is a "memory updated" notice enough? *Hint:* It cut planted memories from 221 to 149, with 70% of people assumed to ignore it. *Follow-up:* What would make people read it?
6. What must deleting a conversation delete? *Hint:* Every memory derived from it, which needs the source recorded at write time. *Follow-up:* How does that interact with backups and logs?
7. What controls does an enterprise admin need? *Hint:* Turn memory off, set retention, and see that it exists without reading every person's memories. *Follow-up:* Who may read another person's memories, and when?
8. When would you ship no memory at all? *Hint:* When retrieval over existing documents covers the need and the data is too sensitive to copy. *Follow-up:* How would you measure whether memory helps?

## Red flags

- One memory per user, recalled everywhere
- Memories with no record of where they came from
- The model saving text from documents and web pages without asking
- Facts from systems of record copied into memory and never re-read
- Deleting a conversation leaves what was learned from it
- No way for a person to see and edit what is remembered
- No admin control to turn memory off or set retention

## Challenges

1. **`createMemoryStore`**: `remember({ user, project, kind, text, from, confirmed? })` returns ids `m1`, `m2` and so on, refuses empty text with a `RangeError`, refuses memories from a document unless `confirmed` ("document memories need confirmation"), and returns the existing id for a duplicate (same user, kind and text, and the same project for facts). `recall(user, project)` returns that user's facts for the project and all of that user's preferences, in the order they were stored. `forgetFrom(sourceId)` deletes every memory from that source and returns how many; `forget(user, id)` deletes one memory only if the user owns it.
2. **`checkFact`**: given a fact `{ value, writtenAt, sourceKey? }`, the time, a `read(key)` function and a maximum age, return `fresh`, `updated` (with the old value as `was`) or `gone` when there is a source, and `unverified` or `expired` when there is not. A fact written in the future is a `RangeError`.

```bash
npx vitest run --config vitest.challenges.config.ts 116-agent-memory
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-23/116-agent-memory).

## Go further

- [Chapter 92](../../part-20/92-agent-ui-security-and-evals/) (agent UI security and evals): prompt injection and how to test for it
- [Chapter 105](../../part-22/105-context-engineering-and-prompt-caching/) (context engineering and prompt caching): what goes into each prompt, and in what order
- [Chapter 106](../../part-22/106-permission-aware-retrieval-and-citations/) (permission-aware retrieval and citations): checking access when a memory points at a source
- [Chapter 46](../../part-13/46-query-cache-and-invalidation/) (query cache and invalidation): memory of a fact is a cache with an invalidation problem
- [Chapter 76](../../part-17/76-privacy-and-consent-architecture/) (privacy and consent architecture): consent, and what withdrawing it deletes
