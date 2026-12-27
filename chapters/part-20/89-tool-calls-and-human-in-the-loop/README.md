# 89 · Tool Calls and Human in the Loop

> Level: L5 · Part 20 · Builds on: 88, 44, 53

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/89-tool-calls-and-human-in-the-loop/). Bug cases on this topic: [Approval Gates Before Production Actions](https://frontendcasebook.com/human-approval-gate-deploy/), [Plan-Act-Observe Agent Loop](https://frontendcasebook.com/agent-loop-plan-act/), [Human-in-the-Loop Before Deploy](https://frontendcasebook.com/human-in-the-loop-deploy/), [MCP Tools vs Giant Prompts](https://frontendcasebook.com/mcp-tools-vs-prompt/).
<!-- casebook:end -->

## The problem

A support agent can search orders, show a chart, fill in a form, change a delivery address, issue a refund and email the customer. Some of those tools run on the server, some run in the browser, and two of them cannot be undone. Three things go wrong in a first version. The client acts on a tool call as soon as its arguments look complete, while they are still streaming: in this chapter's working day of 376 calls, an executor that acts once every required field parses runs 331 of them with truncated arguments, including 73 of the 91 irreversible ones; one refund for 764.10 would have been issued for 7. The client waits for the result of a browser-side tool, which never arrives in the stream, so the spinner never stops on 89 of 200 runs. And it asks the user to approve every call, 376 prompts in a day, until nobody reads them.

## How it works

![Diagram: streamed arguments, then close the call, then approval policy](diagram.svg)

`TOOLS` describes each tool: where it runs (`frontend` or `agent`), its risk (`read`, `reversible` or `irreversible`), and its required arguments. `session` generates a working day of 200 runs and 376 calls, 43 of them with wrong arguments (the agent picked the wrong order or amount). `runEvents` turns each run into AG-UI events (chapter 88), with each call's arguments split into small `TOOL_CALL_ARGS` deltas by `deltas`.

**Arguments are not ready until the call closes.** AG-UI says a consumer must not act on the arguments before `TOOL_CALL_END`: until then the text is a prefix of whatever the producer is sending. It is still useful for preview. `closeJsonLite` closes open strings, arrays and objects and drops a key that has no value yet, so the approval card can fill in as the call streams. `eagerAction` shows the danger of using that preview to act: a number is a valid number at every digit, so `{"orderId":"A-1008","amount":7` parses, and the refund would be for 7. Acting on `TOOL_CALL_END` runs none of the 376 calls early. Even then, closing establishes completeness, not validity: the text may still not parse, and deciding what to do with it is the application's job. A full preview parser, which also handles numbers, literals and escapes cut mid-token, is challenge 1.

**Frontend tools answer in the next run.** The protocol has no channel from the client into a running run. When the agent calls a tool the application advertised, the producer must not answer it: it ends the run as a success, with the unanswered calls in the outcome's `pendingToolCallIds`. The application then executes or declines each one, and the next run's messages carry one tool message per call, keyed by `toolCallId`. A failure or a refusal is still an answer. `pendingFromStream` derives the pending calls from the stream: every call started without a `TOOL_CALL_RESULT`, minus those an interrupt is waiting on. That matters because the list is optional and an interrupted run never carries it: a client that trusts the list alone leaves 52 of 105 frontend calls unanswered, and a continuing run whose history has an unanswered call is one many model APIs reject. `roundTrip` counts each failure.

**Approvals are interrupts.** An irreversible server-side tool, such as `issueRefund`, should not run until a person says yes. The run ends with an interrupt outcome naming the call (`reason: "approval"`, `toolCallId`), and the next run carries a resume list with one entry per interrupt: `resolved` with a payload, or `cancelled`. The client must check that list before it starts the run: every interrupt covered, an omission is never an abandonment, and an expired interrupt can only be abandoned. That check is challenge 2.

**Who approves what.** `approvals` compares three policies, using `catchChance`, an illustrative model in which each prompt makes the next one a little less likely to be read. Asking for every call shows 376 prompts, and by the end of the day the chance a prompt is read is 6%: 10.1 of the 13 wrong irreversible calls get through. Asking for none lets all 13 through and runs 91 irreversible calls without consent. Asking only for irreversible calls shows 91 prompts and lets 7.1 through. The model's numbers are invented; the direction is the point: every prompt spent on a harmless call is attention taken from a dangerous one.

## The code

- [`TOOLS`, `session`, `deltas`, `runEvents`](tool-calls-and-human-in-the-loop.ts): tools by location and risk, a day of calls, and the AG-UI events for each run
- [`closeJsonLite`, `eagerAction`, `argDeltas`](tool-calls-and-human-in-the-loop.ts): previewing streamed arguments, and what acting on the preview does
- [`outcomeOf`, `pendingFromStream`, `roundTrip`](tool-calls-and-human-in-the-loop.ts): the frontend tool round trip and the clients that get it wrong
- [`POLICIES`, `catchChance`, `approvals`](tool-calls-and-human-in-the-loop.ts): approval policies under an illustrative attention model

## Run it

```bash
npx tsx chapters/part-20/89-tool-calls-and-human-in-the-loop/demo.ts
npx vitest run 89-tool-calls-and-human-in-the-loop
```

<!-- demo-output:start -->
```text
MODEL: a support agent's working day of 200 runs and 376 tool calls (176 read, 109 reversible, 91 irreversible); 43 calls have wrong arguments
[1/3] Acting on arguments before TOOL_CALL_END
executor                               calls run with truncated arguments  irreversible ones
-------------------------------------  ----------------------------------  -----------------
acts once every required field parses  331 of 376                          73 of 91
acts on TOOL_CALL_END                  0 of 376                            0 of 91
refund call                                 text so far
------------------------------------------  ------------------------------------------------------
first moment both orderId and amount parse  {"orderId":"A-1008","amount":7
after TOOL_CALL_END                         {"orderId":"A-1008","amount":764.1,"reason":"damaged"}
[2/3] Frontend tools: the answer crosses a run boundary
client                                 what happens
-------------------------------------  --------------------------------------------------------------------------------------------------------------------
waits for a TOOL_CALL_RESULT           never comes for frontend tools: the spinner never stops on 89 of 200 runs
treats RUN_FINISHED as the end         105 frontend calls left unanswered; the next run's history has a dangling call, which many model APIs reject
trusts pendingToolCallIds alone        the list is absent on 44 runs with pending calls (omitted, or the run was interrupted): 52 calls left unanswered
derives pending calls from the stream  answers all 105, executed or declined, in the next run's messages; 91 approval interrupts answered by resume entries
[3/3] Who approves what
policy              prompts  irreversible calls without consent  chance the last prompt is read  wrong irreversible calls that get through
------------------  -------  ----------------------------------  ------------------------------  -----------------------------------------
ask for every call  376      0                                   6%                              10.1 of 13
ask for none        0        91                                  -                               13.0 of 13
ask by risk         91       0                                   20%                             7.1 of 13

RESULT: acting once the required fields parse runs 331 of 376 calls with truncated arguments, including 73 of 91 irreversible ones; acting on TOOL_CALL_END runs none.
        frontend tool results never arrive in the stream: a client that waits hangs on 89 runs, and one that trusts pendingToolCallIds alone leaves 52 calls unanswered; deriving pending calls from the stream answers all 105.
        asking only for irreversible calls shows 91 prompts instead of 376; with an illustrative attention model, 7.1 of 13 wrong irreversible calls get through, against 10.1 when asking for every call and all 13 when asking for none.
```
<!-- demo-output:end -->

## Trade-offs

Waiting for `TOOL_CALL_END` delays execution by the time the arguments take to stream and removes a whole class of wrong actions; preview costs a partial parser. Running a tool in the browser keeps the user's session, permissions and context, but the answer has to cross a run boundary, so the agent's next step waits on the application. Interrupts make approval explicit and auditable, at the price of a second run. Asking by risk needs someone to classify every tool, and the classification is a security decision: a "reversible" tool that emails a customer is not reversible. Approvals are not the whole answer either: in the model, asking only for irreversible calls still lets about half the wrong ones through. Make the prompt specific (the exact amount and recipient), put limits on the tool itself (a refund cap), offer undo for reversible actions, and give the agent less power to begin with.

**Model limits:** one tool call per decision and no retries, the agent's mistakes are uniformly random, the attention model is invented to show the direction of approval fatigue and its numbers are not measurements, every frontend call is answered and nothing is executed twice, and server-side tools always succeed.

## How it's done in production

- [AG-UI 1.0: tool calls](https://docs.ag-ui.com/spec/1.0/events/tool-calls): streamed arguments, not acting before `TOOL_CALL_END`, result content, and the frontend tool round trip with `pendingToolCallIds`
- [AG-UI 1.0: interrupts and resume](https://docs.ag-ui.com/spec/1.0/basic/patterns/interrupt-resume) and [AG-UI: tools](https://docs.ag-ui.com/concepts/tools): approval as an interrupt, resume coverage, expiry, and advertising frontend tools in the run input
- [OWASP Top 10 for LLM applications 2026: excessive agency](https://genai.owasp.org/llm2026/llm032026-excessive-agency/): limit what tools can do, and require a person to approve high-impact actions
- [Nielsen Norman Group: confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/): why overused confirmations become automatic, and why they must say exactly what will happen
- [RFC 8259: JSON](https://www.rfc-editor.org/rfc/rfc8259.html): the grammar a partial parser must accept a prefix of

## Interview angle

1. When can the client act on a streamed tool call? *Hint:* Only after `TOOL_CALL_END`; before that, a number is valid at every digit, and here 73 of 91 irreversible calls would have run with truncated arguments. *Follow-up:* How do you show the call while it streams?
2. How does a browser-side tool return its result to the agent? *Hint:* The run ends as a success with `pendingToolCallIds`; the next run's messages carry a tool message per call. A refusal or an error is still an answer. *Follow-up:* Why can't the client send the result into the running run?
3. Why derive pending calls from the stream instead of trusting the list? *Hint:* The list is optional, and an interrupted run never carries it; trusting it alone left 52 calls unanswered. *Follow-up:* What happens when a model sees a call with no answer in its history?
4. How do you implement "ask before refunding"? *Hint:* The run ends with an interrupt naming the tool call; the next run's resume list answers it with `resolved` and a payload, or `cancelled`. *Follow-up:* What if the user closes the dialog without answering?
5. Should every tool call need approval? *Hint:* No: 376 prompts a day trains people to click yes. Ask for what is irreversible, make reversible actions undoable, and auto-run reads. *Follow-up:* Who decides a tool's risk class?
6. How do you write an approval prompt people actually read? *Hint:* Specific: the exact amount, recipient and consequence, with a default that is safe. *Follow-up:* When would you require typing a value instead of clicking a button?
7. An interrupt expired before anyone answered. What now? *Hint:* It can no longer be answered, only abandoned; the client rejects a resolved entry for it before the run starts. *Follow-up:* Who should set the expiry, and how should the UI show it?
8. What limits would you put on an agent beyond approvals? *Hint:* Fewer tools, narrower permissions, caps on amounts, spend budgets (chapter 94), rate limits, and logs of who approved what. *Follow-up:* How do you test that a prompt injection cannot trigger a refund (chapter 92)?

## Red flags

- Executing a tool call before `TOOL_CALL_END`, or on a preview parse
- Waiting for a `TOOL_CALL_RESULT` that a frontend tool will never get
- Continuing a thread without answering every pending call
- A confirmation dialog on every call, or none on irreversible ones
- Sending a resume list that silently skips an interrupt

## Challenges

1. **`parsePartialJson`**: parse any prefix of a JSON document for preview: keep every complete value, keep the valid part of a number cut mid-token, drop a cut literal or a key without a value, handle escapes cut mid-sequence, agree with `JSON.parse` on complete documents, and throw on text that cannot start any JSON document.
2. **`checkResume`**: check a resume list against the interrupts it answers: every interrupt covered by exactly one entry, status `resolved` or `cancelled`, no `null` payload, no `resolved` answer to an interrupt whose `expiresAt` has passed, and only a warning for an entry naming an unknown interrupt.

```bash
npx vitest run --config vitest.challenges.config.ts 89-tool-calls-and-human-in-the-loop
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-20/89-tool-calls-and-human-in-the-loop).

## Go further

- [Chapter 88](../88-ag-ui-event-protocol/) (the AG-UI event protocol): the events and outcomes this chapter relies on
- [Chapter 44](../../part-13/44-state-machines-and-statecharts/) (state machines and statecharts): modelling a tool call from streaming to approved, executed or declined
- [Chapter 53](../../part-14/53-client-resilience-patterns/) (client resilience patterns): retries, timeouts and idempotency for tools that fail
- [Chapter 92](../92-agent-ui-security-and-evals/) (agent UI security and evals): when the arguments come from untrusted content
