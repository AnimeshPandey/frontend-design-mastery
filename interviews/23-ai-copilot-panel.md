# Interview 23 · Design an AI copilot panel inside a product

> 45-minute frontend system design mock. Level: L5. Chapters: 87, 88, 89, 90, 91, 92.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | What the copilot can read and change, which actions are irreversible, devices, models, compliance |
| Estimate | 5 | Runs per day, tokens per second, stream length, main-thread cost per token, tool calls per run |
| API and client model | 5 | Run, cancel and approval endpoints; the event stream; what the client keeps per thread |
| Component tree | 10 | Panel, transcript, streaming renderer, tool cards, approval prompts, generated UI, shared state |
| Deep dives | 15 | Streaming render cost, event protocol, tool calls and approvals, generative UI, shared state, injection |
| Wrap | 5 | Failure modes, evals, metrics, rollout |

## Clarifying questions

1. Which product is this inside? → A project-management web app: boards, tasks, budgets and comments, used by teams of 5-500.
2. What can the copilot read? → The current board, tasks the user can see, linked documents, and web pages the user pastes.
3. What can it change? → Create, move and edit tasks; reassign people; change budgets; send a summary email. Deleting tasks and sending email are irreversible.
4. Does the copilot run in the browser or on a server? → The agent runs on the company's server and calls a hosted model; some tools run in the browser because they need the user's open board.
5. Which devices? → Desktop browsers first; a narrower panel on tablets. Low-end laptops are common in customer support teams.
6. How do answers arrive? → Streamed token by token over HTTP; the agent team is adopting AG-UI for the event stream.
7. Can the copilot show UI, not just text? → Yes: task lists, a budget chart and confirmation forms, chosen by the agent.
8. Can the user keep editing while the copilot works? → Yes; the copilot and the user edit the same board at the same time.
9. Are there compliance limits? → Customer data stays in the region; every action the copilot takes must be auditable.
10. What does success look like? → Fewer clicks for routine updates, no wrong irreversible actions, and a panel that never freezes the board.

## Client-cost estimate

- **Runs:** 2 million a day, peaking at 120 a second; 30% call at least one tool.
- **Stream:** about 40 tokens a second for 10-20 seconds per answer, so 400-800 events per run.
- **Render cost:** re-rendering the transcript on every token keeps a low-end main thread busy most of the stream; the budget is one render per frame and parsing only the open block.
- **Tool calls:** about 2 per tool-using run; 1 in 4 is irreversible and needs a decision from the user.
- **Shared state:** a board of 200 tasks is about 60 KB as JSON; the agent sends a change every few seconds while it works.

## API and client model

- `POST /agent/runs` starts a run with the thread id, the messages, the board state the client last agreed with, and the frontend tools the client offers; the response is the AG-UI event stream over SSE.
- `POST /agent/runs/{runId}/cancel` stops a run; the client also aborts its fetch so no more tokens are downloaded.
- `POST /agent/threads/{threadId}/resume` starts the next run with answers to interrupts (approvals) and results of frontend tools the last run left pending.
- `GET /agent/threads/{threadId}` returns the thread as a messages snapshot and a state snapshot, for reload and reconnect.
- Client state per thread: messages by id, open tool calls with their streamed arguments, pending approvals, the board state with its version, and the run status (running, finished, interrupted, failed).

## Component tree

```text
CopilotPanel (resizable side panel, its own error boundary)
  ThreadHeader (run status, Stop button, cost so far)
  Transcript (virtualized list of messages)
    StreamingMessage (one render per frame, parses only the open markdown block)
    ToolCallCard (arguments shown after TOOL_CALL_END, result or pending state)
    ApprovalPrompt (irreversible calls only: what, where, undo or not)
    GeneratedView (catalog components with validated props, plain fallback per node)
  Composer (input, attachments, voice button)
RunController (fetch + AbortController, SSE line parser, AG-UI reducer, reconnect by snapshot)
BoardStateBridge (applies STATE_DELTA atomically, keyed by task id, rebases over local edits)
```

## Deep dives

- [87 streaming LLM output](../chapters/part-20/87-streaming-llm-output/): splitting SSE reads on blank lines lost 180 of 817 events while a line buffer kept all 817, and a render per token kept a low-end main thread busy for 7,593 ms of a 9.4 s stream against 1,435 ms with one render per frame and parsing only the open block, so the panel buffers lines, renders once a frame and parses only the open block.
- [88 AG-UI event protocol](../chapters/part-20/88-ag-ui-event-protocol/): a hand-rolled reducer put 41 characters of the answer into a tool bubble and spun forever after a dropped connection, and replaying history as old messages duplicated 469 characters against 0 with snapshots, so the client uses the AG-UI reducer, shows failed and truncated runs, and reconnects with a messages and state snapshot.
- [89 tool calls and human in the loop](../chapters/part-20/89-tool-calls-and-human-in-the-loop/): acting on arguments before TOOL_CALL_END ran 331 of 376 calls with truncated arguments, and asking only for irreversible calls showed 91 prompts instead of 376 while letting fewer wrong ones through, so tool cards act only on complete arguments and approvals are asked by risk.
- [90 generative UI](../chapters/part-20/90-generative-ui/): setting the agent's HTML as innerHTML ran attacker code in 16 of 400 replies, while a component catalog with a props schema ran none and per-node fallback still showed all 400, so generated views come only from the catalog with validated props.
- [91 shared agent state](../chapters/part-20/91-shared-agent-state/): positional patches put 441 writes on the wrong task while the user edited, and a non-atomic applier created or destroyed $540 of budget, so board state is keyed by task id and every delta applies atomically or not at all.
- [92 agent UI security and evals](../chapters/part-20/92-agent-ui-security-and-evals/): rendering model markdown as-is leaked data 20 times with no click, and checking only the recipient of an email blocked 0 legitimate emails while stopping every leak, so images load only from the app's hosts and sinks check where their values came from.

## Accessibility and security

The transcript is a log region that announces a finished answer once, not every token, and the Stop button is reachable from the keyboard at all times. Approval prompts move focus to themselves, state the action and whether it can be undone, and never default to approve. Generated views use the same accessible catalog components as the rest of the product. Model output is untrusted: markdown renders without raw HTML, images load only from allowlisted hosts, off-site links show their destination before opening, and tool arguments that came from pasted web content cannot choose an email recipient. Every tool call, approval and state change is logged with the run id for audit.

## Wrap

Stream over AG-UI with a line-buffered SSE parser and a spec-conformant reducer, render once a frame, and reconnect with snapshots. Act on tool arguments only after they are complete, ask for approval by risk, and answer frontend tools in the next run. Render generated UI from a catalog with schemas, and share board state keyed by id with atomic deltas. Watch time to first token, main-thread busy time during streams, abandoned runs, approval rate and reversals, fallback nodes per reply, rejected deltas, and eval scores for injection resistance on every model change.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Streams with abort, parses SSE by lines, and keeps rendering under a frame budget on low-end devices.
- **Senior:** Designs tool cards and approval prompts that act only on complete arguments and ask only for risky calls.
- **Senior:** Renders model output safely: no raw HTML, allowlisted images, generated UI from known components.
- **Staff:** Adopts a shared event protocol (AG-UI) so several agent teams can ship into the same panel, with a conformance check in CI.
- **Staff:** Defines the shared-state contract between agent and board: ids, versions, atomic deltas, rebase rules and snapshot cadence.
- **Staff:** Builds the eval and observability loop: injection evals with intervals, traces per run, and alerts on reversals and stuck runs.
- **Principal:** Decides which actions the copilot may ever take without a person, and who owns that policy as models change.
- **Principal:** Weighs building on an open protocol against a vendor SDK, and plans for models and providers changing every few months.
- **Principal:** Sets the budget and the success measure for the copilot as a product, and the point at which a feature should be cut.

## Red flags

- Re-rendering the whole transcript on every token
- Running a tool as soon as its arguments look parseable
- An approval prompt for every call, or for none
- Setting the agent's HTML with `innerHTML`
- Applying the agent's state patches by array index while the user edits
- Treating pasted web content as trusted instructions

## Follow-ups

1. How does the panel behave when the user reloads in the middle of a run?
2. How would you let the copilot use a tool that only exists in the browser, such as reading the user's selection?
3. What changes if two people use the copilot on the same board at once?
4. How do you test that a new model version is not easier to inject than the old one?
5. How would you show cost and latency to the user without making the panel noisy?
6. What would you change to support voice input and spoken answers?
