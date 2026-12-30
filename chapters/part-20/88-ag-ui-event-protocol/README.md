# 88 · The AG-UI Event Protocol

> Level: L5 · Part 20 · Builds on: 87, 28, 49

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/88-ag-ui-event-protocol/).
<!-- casebook:end -->

## The problem

An agent does more than stream text. In one run it plans, updates shared state, starts a tool call while its sentence is still arriving, gets the tool's result, and answers. A team that invents its own stream format usually writes a reducer like the one in this chapter: text goes into the newest bubble, a tool call becomes a new bubble, and the run is "done" when a done event arrives. On this chapter's run of 105 events, that reducer puts 41 characters of the assistant's sentence into the tool call's bubble, because the tool call opened halfway through the sentence. When the run fails with an error, or the connection drops, the spinner spins forever: nothing in the stream says the run is over. A malformed id is rendered anyway, so the bug surfaces later somewhere harder to find. And when the user reloads the thread, the server streams the old messages again and the transcript shows them twice.

AG-UI is an open protocol for exactly this stream: the events an agent backend sends to a user-facing app. This chapter teaches the general pattern (typed events, a lifecycle, open-content-close streaming, snapshots and deltas) and maps it onto AG-UI 1.0's real event names, checked against the specification.

## How it works

![Diagram: agent events, then expand chunks, then protocol reducer](diagram.svg)

`FAMILIES` lists AG-UI 1.0's 31 event types in eight families: runs and steps, text messages, tool calls, reasoning, state, activity, subagents, and passthrough (`RAW` and `CUSTOM`). `agentRun` produces one run of 105 events: `RUN_STARTED`, a step, a `STATE_DELTA` that writes the plan, a message that opens a `search` tool call halfway through and interleaves its arguments with the rest of the sentence, the `TOOL_CALL_RESULT`, a second step with the answer, and `RUN_FINISHED`.

**The lifecycle.** `apply` is the reducer, and `run` folds a whole stream through it. A stream must begin with `RUN_STARTED` (or `RUN_ERROR`). Everything opened inside the run must be closed before `RUN_FINISHED`. After `RUN_FINISHED`, only a new `RUN_STARTED` or a late `RUN_ERROR` may follow; after `RUN_ERROR`, only a new `RUN_STARTED`. The outcome on `RUN_FINISHED` says why the run ended: absent or `success` (which can still name `pendingToolCallIds`, chapter 89), `interrupt` (the run waits for an answer, resumed by the next run), or `cancelled`. `finish` turns a run that never closed into `truncated`, so a dropped connection is never reported as success.

**Open, content, close.** Messages, tool calls and reasoning messages are each opened by a `*_START`, extended by content events, and closed by a `*_END`, matched by id; steps open and close by name. All four interleave freely, which is why the reducer tracks every open id in one set instead of "the current bubble". Opening an id that is already open, or sending content for one that is not, is fatal. A closed message is not sealed: a new `TEXT_MESSAGE_START` with the same id reopens it, and its content appends. The `*_CHUNK` events are a compact spelling of the triad that a consumer must expand before verification runs and before application code sees them; that expansion is challenge 1.

**Unknown is not wrong.** The specification's processing rule is asymmetric. An event type the consumer does not recognise is dropped with a warning, because the sender may be newer. A field the protocol does describe, holding a value the schema rejects, is fatal: the consumer must fail the run instead of coercing it. In the demo, a `TEXT_MESSAGE_TRANSLATION` event from a newer version is dropped with a warning and the run succeeds; a `messageId` sent as the number 3 rejects the run.

**State.** `STATE_SNAPSHOT` replaces the shared state; `STATE_DELTA` amends it with an RFC 6902 JSON Patch. A patch applies atomically: if it fails, the consumer must warn, may keep its previous state instead of failing the run, and must adopt the next snapshot. `applyPatchLite` handles `add`, `replace` and `remove`; the full standard, with `move`, `copy` and `test`, is challenge 2.

**Versions.** In 1.0 a producer declares `protocolVersion` on `RUN_STARTED`, and a client declares it on its run input. A missing value means a peer from before the field existed. This chapter's model streams leave it out and the reducer does not read it.

**No resumption.** AG-UI's HTTP binding does not use SSE's `Last-Event-ID`. When a client reconnects or reloads, it starts a new run with a new `runId`, and a producer that restates the thread's history must do it with snapshots. `restreamHistory` restates it by streaming the old messages again: each `TEXT_MESSAGE_START` reopens a message the client already has, and its content appends, duplicating 469 characters. `snapshotHistory` sends `MESSAGES_SNAPSHOT` and `STATE_SNAPSHOT` instead: the first reconciles by id (a known message is replaced in place, a new one appended, a missing one dropped), and the second replaces the state. Nothing is duplicated, even when the snapshots arrive twice. The property test checks this, and the misplaced-text count, for 30 seeds.

## The code

- [`FAMILIES`, `EVENT_TYPES`, `familyOf`](ag-ui-event-protocol.ts): AG-UI 1.0's 31 event types in eight families
- [`createClient`, `apply`, `finish`, `run`](ag-ui-event-protocol.ts): the reducer: lifecycle, open ids, outcomes, unknown types and malformed values
- [`applyPatchLite`](ag-ui-event-protocol.ts): `add`, `replace` and `remove` for `STATE_DELTA`
- [`agentRun`](ag-ui-event-protocol.ts): one run with a plan, an interleaved tool call, its result and an answer
- [`bespoke`](ag-ui-event-protocol.ts): the hand-rolled reducer it is compared with
- [`restreamHistory`, `snapshotHistory`](ag-ui-event-protocol.ts): two ways to restate a thread after a reload

## Run it

```bash
npx tsx chapters/part-20/88-ag-ui-event-protocol/demo.ts
npx vitest run 88-ag-ui-event-protocol
```

<!-- demo-output:start -->
```text
MODEL: one agent run as 105 AG-UI events: a plan in shared state, a message that opens a search tool call halfway through, the tool result, and an answer
[1/3] The run, by event family
family          event types in AG-UI 1.0  events in this run
--------------  ------------------------  ------------------
runs and steps  5                         6
text messages   4                         83
tool calls      5                         13
reasoning       7                         0
state           3                         3
activity        2                         0
subagents       3                         0
passthrough     2                         0
after the run                          value
-------------------------------------  -------------------------------------------------------------------------
status                                 succeeded
messages (assistant, tool, assistant)  assistant 83 chars, tool 60 chars, assistant 386 chars
tool call                              search({"query":"streaming markdown parsers","limit":3}) in message msg-1
shared state                           {"plan":["search","draft","cite"],"done":3}
[2/3] The same streams through a hand-rolled reducer and an AG-UI reducer
situation                                               hand-rolled reducer                                   AG-UI reducer
------------------------------------------------------  ----------------------------------------------------  ---------------------------------------------------------------------------
a tool call opens while the message is still streaming  41 characters of the message land in the tool bubble  0 misplaced; arguments parse as JSON: true
RUN_ERROR arrives mid-message                           status stays "running": the spinner never stops       status "failed", keeping the 173 characters delivered
the connection drops before RUN_FINISHED                status stays "running"                                status "truncated", never reported as success
an event type from a newer version                      ignored silently                                      status "succeeded"; warning: dropped unknown event TEXT_MESSAGE_TRANSLATION
messageId sent as a number                              rendered anyway as "draft and so..."                  status "rejected": TEXT_MESSAGE_CONTENT.messageId must be a string
[3/3] The thread is reloaded and the producer restates its history
restated as                                            duplicated characters  state unchanged  status
-----------------------------------------------------  ---------------------  ---------------  ---------
the old messages streamed again (START, CONTENT, END)  469                    true             succeeded
MESSAGES_SNAPSHOT and STATE_SNAPSHOT                   0                      true             succeeded
the snapshots sent twice                               0                      true             succeeded

RESULT: a hand-rolled reducer puts 41 characters of the answer into the tool bubble, spins forever after RUN_ERROR or a dropped connection, and renders a malformed messageId; the AG-UI reducer gets all 105 events right, reports failed and truncated runs, drops an unknown event type with a warning, and rejects the malformed value.
        restating history by streaming old messages again duplicates 469 characters, because a reopened message appends; MESSAGES_SNAPSHOT and STATE_SNAPSHOT reconcile by id and duplicate 0, even when sent twice.
```
<!-- demo-output:end -->

## Trade-offs

A protocol costs a little: more event types than a bespoke stream, explicit ids on every content event, and a reducer that enforces rules instead of guessing. What it buys is a client that can tell a finished run from a failed or abandoned one, render interleaved work correctly, and talk to any backend that speaks it. Strictness is a choice too. Rejecting a run over one malformed field feels harsh, but repairing it hides a producer bug; dropping unknown event types keeps old clients working with new servers. Snapshots cost bandwidth, since they restate everything, but make reconnection idempotent; deltas are small but need a consistent base. Sending a snapshot after a failed delta, or periodically, bounds how long a client can drift.

**Model limits:** one agent and one lane (no subagents), no reasoning or activity events, outcomes are read but interrupts are not validated, `MESSAGES_SNAPSHOT` ignores the exceptions for client-only activity and reasoning messages, required fields are checked only for type, a tool result's `content` is accepted only as text, and there is no transport: the events arrive already parsed (chapter 87 parses them).

## How it's done in production

- [AG-UI 1.0: events](https://docs.ag-ui.com/spec/1.0/events) and [run lifecycle](https://docs.ag-ui.com/spec/1.0/events/lifecycle): the 31 event types, what may start and end a run, and the three outcomes
- [AG-UI 1.0: the streaming pattern](https://docs.ag-ui.com/spec/1.0/basic/patterns/streaming): open, content and close, interleaving, and the chunked form with its first-chunk and conflicting-repeat rules
- [AG-UI 1.0: versioning](https://docs.ag-ui.com/spec/1.0/basic/versioning): who declares `protocolVersion`, and what its absence means (checked 30 December 2026)
- [AG-UI 1.0: processing model](https://docs.ag-ui.com/spec/1.0/basic/processing): unrecognised material is dropped or stripped; a malformed known value is fatal
- [AG-UI 1.0: snapshots and deltas](https://docs.ag-ui.com/spec/1.0/basic/patterns/snapshots), [state events](https://docs.ag-ui.com/spec/1.0/events/state) and [the HTTP and SSE binding](https://docs.ag-ui.com/spec/1.0/basic/transports/http-sse): replacing, amending, reconciling messages by id, and that there is no `Last-Event-ID` resumption
- [RFC 6902: JSON Patch](https://www.rfc-editor.org/rfc/rfc6902.html) and [RFC 6901: JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901.html): the patch operations, atomicity, and `~0` and `~1` escaping

## Interview angle

1. What does an agent stream need that a chat stream does not? *Hint:* Typed events for runs, steps, tool calls, state and errors, matched by id, so the client can render interleaved work and know when a run has ended. *Follow-up:* Which of AG-UI's eight families would you implement first?
2. A tool call opens while a message is still streaming. What breaks? *Hint:* A reducer that appends to "the current bubble" misplaces text; here 41 characters landed in the tool bubble. Track open items by id. *Follow-up:* How do you render a tool call inside the message that started it?
3. How does a client know a run is over? *Hint:* `RUN_FINISHED` with an outcome (success, interrupt, cancelled) or `RUN_ERROR`; a stream that ends without either is truncated, not successful. *Follow-up:* What should the UI show for each?
4. A server sends an event type your client does not know. What do you do? *Hint:* Drop it with a warning; the server may be newer. A known field with an invalid value is different: fail the run. *Follow-up:* Why not coerce `messageId: 3` to `"3"`?
5. How should shared state travel? *Hint:* Snapshots replace, RFC 6902 deltas amend, a delta applies atomically, and a failed delta is skipped with a warning; the next snapshot resynchronises. *Follow-up:* What if the client edits the same state (chapter 91)?
6. The user reloads mid-conversation. How do you restore the thread? *Hint:* The client starts a new run, and the producer restates history as `MESSAGES_SNAPSHOT`, which reconciles by id, and `STATE_SNAPSHOT`, which replaces; streaming old messages again duplicated 469 characters. *Follow-up:* Why not resume with `Last-Event-ID`?
7. What is the chunked form for? *Hint:* Producers that cannot know when a message starts or ends send `*_CHUNK` events; the consumer expands them and closes the item when the stream can no longer continue. *Follow-up:* What closes a chunk stream, and what does not?
8. Would you adopt AG-UI or design your own stream? *Hint:* A protocol gives you a tested lifecycle and interoperability; a bespoke stream re-learns the failure cases one incident at a time. *Follow-up:* What would make you design your own anyway?

## Red flags

- A reducer that appends text to "the current bubble" instead of tracking items by id
- No terminal event, so a failed or dropped run spins forever
- Throwing on unknown event types, or silently accepting malformed values
- Applying half a JSON Patch, or acting on tool arguments before the call closes
- Re-streaming old messages on reconnect instead of sending snapshots

## Challenges

1. **`expandChunks`**: expand `TEXT_MESSAGE_CHUNK` and `TOOL_CALL_CHUNK` into start, content and end events: synthesise the opener from the first chunk, close the item when a different item or any other event arrives (except `RAW`, activity events, `REASONING_ENCRYPTED_VALUE` and subagent events), and reject a first chunk missing its identifiers or a continuation that contradicts its opener.
2. **`applyPatch`**: implement RFC 6902 in full: `add`, `remove`, `replace`, `move`, `copy` and `test`, JSON Pointer escaping, the `-` index, deep equality for `test`, and atomic failure that leaves the input untouched.

```bash
npx vitest run --config vitest.challenges.config.ts 88-ag-ui-event-protocol
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-20/88-ag-ui-event-protocol).

## Go further

- [Chapter 87](../87-streaming-llm-output/) (streaming LLM output): parsing the SSE stream these events arrive on
- [Chapter 89](../89-tool-calls-and-human-in-the-loop/) (tool calls and human in the loop): frontend tools, `pendingToolCallIds` and interrupts
- [Chapter 91](../91-shared-agent-state/) (shared agent state): when the user and the agent edit the same state
- [Chapter 49](../../part-14/49-deployment-skew-and-versioning/) (deployment skew and versioning): old clients meeting newer servers
