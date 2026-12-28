# 162 · Durable Agent Runs

> Level: L5 · Part 29 · Builds on: 158, 159

## The problem

An agent refunds an order. It calls the payment service, the service pays, and the process is redeployed before the answer is written down. Something has to carry on. A naive restart begins again from the user's message: it asks the model again, which may answer differently, and it sends the payment again.

In the demo the model is built to do exactly that: asked a second time for the refund, it proposes 400 instead of 40. A person approved 40.

## How it works

![Diagram: event log, then replay, then keyed tool](diagram.svg)

The run is a list of events: what was asked, what the model replied, what a person decided, which call started and which finished. `createDurableAgentRuns` holds nothing else. `resume` reads the log, works out where the run stands, does the next thing, records it and repeats.

Three rules carry it.

1. **The model's reply is recorded before anything acts on it.** A model does not answer the same way twice, so a restart reads the answer and never asks again. What a person approved is what runs.
2. **A call is marked started before the tool runs, and finished after.** A call that started and never finished may or may not have happened. The run tries it again with the same key, `runId:callNumber`, and the far side answers a key it has seen without doing the work twice.
3. **A write succeeds only if nobody else wrote in between.** `append` takes the number of events the writer has seen. A second worker cannot write over the first, gets `overtaken` and stops. It may already have run the tool by then: only the key protects the payment.

Waiting for a person is then ordinary. The run returns `waiting`, the process can exit, and `decide` adds the answer to the log hours later.

In the demo the refund request is sent twice and paid once, and the model is asked 3 times across 4 workers.

## The code

- [`createDurableAgentRuns`](durable-agent-runs.ts)
- [`memoryLog`](durable-agent-runs.ts)

## Run it

```bash
npx tsx chapters/part-29/162-durable-agent-runs/demo.ts
npx vitest run chapters/part-29/162-durable-agent-runs
```

<!-- demo-output:start -->
```text
MODEL: an invented refund agent, one worker process after another
what happened           result                                           
----------------------  -------------------------------------------------
first worker            waits for a person: refund 40                    
restart while waiting   waits for a person: refund 40                    
approved, then a crash  the process died before it could write the result
another worker resumes  done: I refunded 40.                             
What the log saved

RESULT: model calls: 3
        refund requests sent: 2
        refunds paid: 1 of 40
        events in the log: 9
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Keep the run in memory | Very little code | A deploy loses every run in flight |
| Record events and replay | Survives restarts, and the history is an audit trail | The log format has to stay readable as the code changes |
| Save a snapshot of state | Fast to load | Says where you are and not how you got there |
| A workflow engine | Retries, timers and versioning are solved | A service to run and its programming rules to learn |
| Ask a person for every action | Few surprises | Slow, and people approve without reading |

**Model limits:** the model and the tools are synchronous functions, the log is an array in one process and a crash is an exception. Leases, timeouts, streaming, parallel tool calls and changes to the log format are left out. `maxCalls` counts model replies, not retries, so a tool that always throws is tried again on every resume. Every unfinished call is retried, which assumes that every tool honours the key, and a tool renamed during a call is reported as missing even if it ran.

The key only helps if the far side honours it. When a tool has no way to recognise a repeat, the honest choice after a crash is to stop and ask a person whether it happened.

## How it's done in production

- The log is a database table with a unique index on run and position, which makes `append` a single insert.
- Workers take a lease on a run so that two rarely collide. The position check is still there for when they do.
- Workflow engines work this way. Temporal, for example, requires workflow code to be deterministic for replay and puts model calls and API calls in activities, whose results are recorded.
- Payment APIs accept an idempotency key. Stripe's v1 API returns the saved result for a repeated key, even a 500 error, and may remove keys that are at least 24 hours old. A started call that is retried later than that needs another check.
- The log holds prompts, arguments and tool output. Treat it as personal data.

Sources, checked 28 December 2026: [Temporal workflow definition](https://docs.temporal.io/workflow-definition), [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests), [AWS Builders' Library: making retries safe](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/).

## Interview angle

1. An agent's server restarts in the middle of a run. What should happen? *Hint:* separate what is known from what is not. *Follow-up:* what does the user see meanwhile?
2. Why not simply call the model again on restart? *Hint:* would it say the same thing? *Follow-up:* what has a person already approved?
3. A tool call started and the process died. Did it happen? *Hint:* you cannot know from your side. *Follow-up:* what do you need from the other side?
4. Where does the idempotency key come from, and what must be true of it? *Hint:* the second try has to build the same one. *Follow-up:* why not a random id made at call time?
5. Two workers pick up the same run. What protects the log, and what protects the payment? *Hint:* two different things need protecting. *Follow-up:* is a lock with a timeout enough?
6. The tool cannot recognise repeats. Now what? *Hint:* at most once or at least once. *Follow-up:* which would you choose for an email, and which for a charge?
7. You change the agent's prompt while runs are waiting for approval. What happens to them? *Hint:* what is replayed and what is asked fresh. *Follow-up:* and if a tool is renamed?
8. How do you stop a run that never ends? *Hint:* count something in the log. *Follow-up:* what should the user be told?

## Red flags

- The history of a run lives only in the memory of one process.
- A restart asks the model again for a step it had already answered.
- The idempotency key is generated afresh on each attempt.
- A failed or timed out call is assumed not to have happened.
- Approval is stored as a flag on the run, so it applies to whatever call comes next.
- There is no limit on steps or spend.

## Challenges

1. **`parseLog`**: it takes a log as text, one JSON event per line. A crash can leave the last line cut off: ignore any last line that has no newline. A broken line anywhere else must throw, because silently skipping it would replay a call.
2. **`isLooping`**: it takes the events and a number. Return true when that many of the latest model replies are the same tool with the same arguments, so that a run going in circles can be stopped early.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/162-durable-agent-runs).

## Go further

[Chapter 158](../158-agent-loop-on-a-server/) is the loop that this one makes survive a restart. Read a workflow engine's documentation on replay before writing your own for anything that moves money.
