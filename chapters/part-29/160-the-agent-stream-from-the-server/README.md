# 160 · The Agent Stream From the Server

> Level: L5 · Part 29 · Builds on: 158, 159

## The problem

An agent answers over a stream. Halfway through, the user's train enters a tunnel. When the connection comes back, the simplest server starts the request again. The tool that was already called is called again, the answer is written a second time in different words and the screen shows both halves joined.

The second problem appears when something fails. A tool throws while a message is half written. The stream stops, the screen keeps a spinner forever and the error text, with a database user's name in it, is in the browser's network tab.

## How it works

![Diagram: steps, then events, then log](diagram.svg)

**Events.** `run` turns the agent's steps into AG-UI events. It starts with `RUN_STARTED`, which says `protocolVersion` 1.0, and ends with exactly one of `RUN_FINISHED` or `RUN_ERROR`. A message is opened before its text and closed before anything else happens, including a failure.

**Log.** `record` writes each event to a `RunLog`, which numbers them from 1. The run writes at its own speed. It does not know who is reading.

**Connection.** `log.after(last)` yields what came after that number and then waits for more. `frame` writes each entry as a server-sent event with its number as the `id`, and `readFrames` reads them back even when a network chunk ends in the middle of one. It reads only what this server writes, plus comment heartbeats. Decode bytes with a `TextDecoder` in stream mode first, so a character split across chunks survives.

So a reconnect is a read, not a run. In the demo the first connection drops after event 4, the second gets events 5 to 13 and the tool has been called once.

This replay is ours, on top of AG-UI. The HTTP binding in AG-UI 1.0 has no resumption: a standard client ignores the `id` line, and for it a broken stream is the end of that run. Trying again means a new run. So the client that resumes has to be one you write.

With `EventSource` the browser sends the last id back in a `Last-Event-ID` header. It also reconnects after a stream closes, so answer with status 204 once the client has the final event. `EventSource` can only send a GET. A client that posts a request and reads the body keeps the number and sends it itself.

**Order.** `problems` checks what a screen relies on: one start and one end, nothing outside them, no text for a message that is not open, no result for a call that was never made and nothing left open. It does not check every field.

**Stopping and asking.** A stop is a request of its own. A dropped connection must not stop the run. On a stop the run no longer waits for the current step, starts no later one and ends with `RUN_ERROR` and the code `cancelled`. A tool that does not take the signal carries on by itself. The events page lists no event for a stop, so that code is this chapter's choice. When a person must decide, the run finishes with an `interrupt` outcome, and the answer arrives later as a new run.

## The code

- [`run`](the-agent-stream-from-the-server.ts): steps in, ordered events out
- [`RunLog` and `record`](the-agent-stream-from-the-server.ts): writing apart from reading
- [`frame` and `readFrames`](the-agent-stream-from-the-server.ts): the wire
- [`problems`](the-agent-stream-from-the-server.ts): the order a screen needs

## Run it

```bash
npx tsx chapters/part-29/160-the-agent-stream-from-the-server/demo.ts
npx vitest run chapters/part-29/160-the-agent-stream-from-the-server
```

<!-- demo-output:start -->
```text
MODEL: one invented support question answered by a run of 4 steps
[1/3] The screen reads, loses its connection and reads again
connection  event ids  tool calls made so far
----------  ---------  ----------------------
first       1 to 4     0                     
second      5 to 13    1                     
[2/3] What arrived
id  type                
--  --------------------
1   RUN_STARTED         
2   TEXT_MESSAGE_START  
3   TEXT_MESSAGE_CONTENT
4   TEXT_MESSAGE_END    
5   TOOL_CALL_START     
6   TOOL_CALL_ARGS      
7   TOOL_CALL_END       
8   TOOL_CALL_RESULT    
9   TEXT_MESSAGE_START  
10  TEXT_MESSAGE_CONTENT
11  TEXT_MESSAGE_CONTENT
12  TEXT_MESSAGE_END    
13  RUN_FINISHED        
[3/3] How other runs end
run                last event                                                                order problems
-----------------  ------------------------------------------------------------------------  --------------
a tool throws      {"type":"RUN_ERROR","message":"The run failed.","code":"failed"}          0             
the user stops it  {"type":"RUN_ERROR","message":"The run was stopped.","code":"cancelled"}  0             
approval needed: {"type":"RUN_FINISHED","threadId":"t1","runId":"r1","outcome":{"type":"interrupt","interrupts":[{"id":"i1","reason":"confirmation","message":"Refund $40?"}]}}

RESULT: The screen received 13 events over 2 connections and the tool ran 1 time.
        Order problems in the replayed stream: 0.
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Stream straight from the model to the response | Very little code | A lost connection loses the run or repeats it |
| A log in memory | Replay while the process lives | Gone on restart, and only one server has it |
| A log in a shared store | Any server can serve a reconnect | A write for every event, and expiry to manage |
| A snapshot plus later events | A late screen catches up fast | Two shapes to keep in step |

**Model limits:** the log lives in one process, nothing limits its size and a reader that leaves while waiting is only released at the next event. There is no sign in here: a real server checks that the person asking for a run's events is allowed to see them. The steps are written by hand in place of a model.

## How it's done in production

- [AG-UI events](https://docs.ag-ui.com/concepts/events): the event types, the fields and the rule that a run ends with `RunFinished` or `RunError`.
- [AG-UI interrupts](https://docs.ag-ui.com/concepts/interrupts): finishing with an interrupt and resuming with a new run.
- [AG-UI 1.0: the HTTP and SSE binding](https://docs.ag-ui.com/spec/1.0/basic/transports/http-sse): `id` lines are ignored and there is no resumption (checked 30 December 2026).
- [AG-UI 1.0: versioning](https://docs.ag-ui.com/spec/1.0/basic/versioning): a producer declares its version on `RUN_STARTED`.
- [HTML: server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html): the frame format, the `id` field and `Last-Event-ID`.
- [MDN: AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal): the signal that carries a stop into the tools.

## Interview angle

1. A user loses the connection halfway through an answer. What happens in your design? *Hint:* the run keeps going and the client reads the log from its last number. *Follow-up:* how long do you keep the log?
2. Why must a run end with exactly one final event? *Hint:* the screen needs to know whether to keep waiting. *Follow-up:* what does the client do when neither arrives?
3. Where do you number events? *Hint:* where they are stored, so two readers agree. *Follow-up:* what changes with two servers?
4. A tool throws. What does the user receive? *Hint:* closed messages, a plain sentence and a code. *Follow-up:* where does the detail go, and how do you join the two later?
5. The user presses stop. What actually stops? *Hint:* the run stops waiting and starts nothing new, while the running tool ends only if it takes the signal. *Follow-up:* what if it had already charged a card?
6. The browser reads chunks that split a frame in two. How do you parse? *Hint:* keep the unfinished tail and join it to the next chunk. *Follow-up:* what if the split is inside a multi byte character?
7. A screen joins an hour long run late. What do you send? *Hint:* a snapshot of the state and then the events after it. *Follow-up:* how do you keep the snapshot and the events from overlapping?
8. Who may read a run's events? *Hint:* the check is on every read, against the owner of the thread, not on knowing the run id. *Follow-up:* what about a shared conversation?

## Red flags

- A reconnect that starts the model again.
- Error messages from tools or the database copied into the stream.
- A parser that assumes one network chunk is one event.
- A stop button that hides the spinner while the tool keeps running.
- Anyone who knows a run id can read it.

## Challenges

1. **`coalesce`**: it takes a list of events. Return a new list in which neighbouring `TEXT_MESSAGE_CONTENT` events of the same message are one event with the text joined. Keep every other event where it was and leave the input unchanged.
2. **`snapshot`**: it takes the events of a run so far. Return `messages` as `{ id, text }`, `toolCalls` as `{ id, name, args, result }` with `result` only once it has arrived, and `status`, which is `running`, `done`, `waiting` for an interrupt or `failed` for an error.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/160-the-agent-stream-from-the-server).

## Go further

[Chapter 158](../158-agent-loop-on-a-server/) is the loop that produces these steps. The HTML specification's section on server-sent events is short and worth reading once from start to end.
