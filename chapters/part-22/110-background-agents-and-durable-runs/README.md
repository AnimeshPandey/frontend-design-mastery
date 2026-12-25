# 110 · Background Agents and Durable Runs

> Level: L6 · Part 22 · Builds on: 88, 53, 33

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/110-background-agents-and-durable-runs/). Bug cases on this topic: [When to Graduate to Hosted Mastery (L2)](https://frontendcasebook.com/fe-mastery-agent-l2/), [How Long Waits Feel (Chronoception)](https://frontendcasebook.com/chronoception-wait-modal/).
<!-- casebook:end -->

## The problem

A sales assistant runs in the background: it finds leads, reads their history, drafts emails, waits for a manager to approve them, sends them and logs each one in the CRM. A run is 10-80 steps and takes about 12 minutes; some wait days for the approval. The first version ran each agent as a long request on a web server, and the servers were restarted, scaled down or redeployed about once an hour:

- **A crash ended the run.** 82.3% of runs finished, and 150 per 1,000 stopped half done, with some emails or CRM writes already made.
- **The fix was to retry the whole run.** Every run finished, but each crash redid the steps before it: 1,467 minutes of model calls and tools per 1,000 runs, and 835 emails and CRM writes done twice.
- **Runs waiting for an approval held a worker.** 156.7 worker-hours per 1,000 runs were spent waiting, and 162 of 290 waits were lost to a restart before the manager answered.
- **Deploys changed the steps under running runs.** Runs that resumed on the new code skipped the new step without anyone noticing.

Chapter 53 made one request survive a flaky network; this chapter makes a run of hundreds of requests survive crashes, people and deploys.

## How it works

![Diagram: journaled steps, then parked waits, then versioned code](diagram.svg)

**Journal every step, and give every effect an idempotency key.** `recover` runs 1,000 runs against crashes every 60 minutes on average:

- **Saving a checkpoint after each step** lets a run continue where it stopped: 31 minutes redone per 1,000 runs instead of 1,467. But a crash after an email is sent and before the checkpoint is saved sends it again: 17 per 1,000 runs.
- **A journal plus idempotency keys** closes that gap: each effect carries a key built from the run and the step, such as `run-7:send`, and the service that performs it does it once per key and returns the saved result for a retry. Duplicates fell to 0.

This is durable execution. Temporal, Restate, Inngest, Cloudflare Workflows and Vercel's Workflow SDK all record each step's result; when a run resumes, the code runs again from the top and each finished step returns its recorded result instead of running. Two rules follow, and every engine's documentation repeats them in some form. First, the code between steps must make the same calls every time: no clocks, random numbers or unordered maps deciding which step comes next, unless the engine makes them replay-safe, as Temporal's TypeScript SDK and the Workflow SDK do. Temporal also needs the same order, because it matches steps by position; Inngest and Cloudflare Workflows match them by name. Second, anything with an effect belongs inside a step, with a key. Stripe's v1 API idempotency keys are the model for the receiving side: kept for at least 24 hours, rejected if reused with different parameters, and answered with the first response, even a 500 error.

**Park runs that wait for people.** `wait` gives 290 runs an approval that comes within minutes, hours or days:

- **Holding the worker with a 1-hour timeout** spends 112.7 worker-hours per 1,000 runs and loses 167 of 290 waits, most of them answers that came after the hour.
- **Holding it without a timeout** spends 156.7 and loses 162 to restarts.
- **Parking the run** writes a "waiting for approval" entry, frees the worker, and resumes the run when the answer arrives as a signal or event: 0.0 worker-hours, 0 of 290 lost. The median run resumes 1.63 hours after it parks, because people take that long to answer.
- **Parking and notifying the person** brings the median down to 0.41 hours.

Cloudflare Workflows' `step.waitForEvent`, Temporal's signals and Step Functions' callback tasks are all ways to park.

**Keep old runs on the code they started with.** `deploy` inserts a step at step 12 while 1,000 runs are in flight:

- **Resuming from saved state on the new code** silently skips the new step in 829 runs: nothing compares the code with what the run has already done.
- **Replaying the journal on the new code** catches it and fails the same 829 runs with a non-determinism error: safe, but still 829 failed runs.
- **Branching on a version marker** (Temporal's `patched()`) keeps both paths in the code until the oldest run drains, 3 days here; then delete the old path and swap `patched()` for `deprecatePatch()`, and later remove that too.
- **Pinning each run to the version it started on** keeps old workers running for those 3 days instead.

**Let the UI follow a run it did not start.** A background run outlives the tab that started it. The UI lists runs from the server, and subscribes to one with a stream whose events have ids, so a reconnect sends `Last-Event-ID` and catches up from there (chapter 28). The AI SDK's resumable streams store the stream in Redis and resume it from a `GET` endpoint; its docs warn that stopping the stream in the browser is only a disconnect, so cancelling the run needs its own endpoint. The events themselves are chapter 88's: steps started and finished, state snapshots and deltas, and an interrupt when the run parks for a person.

## The code

- [`agentRuns`, `RECOVER`, `recover`](background-agents-and-durable-runs.ts): surviving crashes: in memory, restart, checkpoints, a journal with idempotency keys
- [`approvals`, `WAIT`, `wait`](background-agents-and-durable-runs.ts): waiting for a person with a worker held or the run parked
- [`inFlight`, `DEPLOY`, `deploy`](background-agents-and-durable-runs.ts): deploying new code under runs in flight

## Run it

```bash
npx tsx chapters/part-22/110-background-agents-and-durable-runs/demo.ts
npx vitest run 110-background-agents-and-durable-runs
```

<!-- demo-output:start -->
```text
MODEL: background agent runs of 10-80 steps of 2-30 s, 15% of them side effects; a worker crashes or is redeployed every 60 minutes on average
[1/3] 1,000 runs, four ways to survive a crash
what happens after a crash                           runs finished  minutes of work redone, per 1,000 runs  side effects done twice, per 1,000 runs  runs left half done, per 1,000
---------------------------------------------------  -------------  --------------------------------------  ---------------------------------------  ------------------------------
keep the run in memory; a crash ends it              82.3%          0                                       0                                        150
retry the whole run from the start                   100.0%         1,467                                   835                                      0
save a checkpoint after each step                    100.0%         31                                      17                                       0
journal each step; effects carry an idempotency key  100.0%         31                                      0                                        0
[2/3] 30% of 1,000 runs stop for a person's approval: half answer within 10 minutes, 30% within 8 hours, the rest in 1-3 days; a notification makes them answer 4x sooner
how the run waits                           worker-hours held, per 1,000 runs  runs lost while waiting  median hours to finish, runs that finished
------------------------------------------  ---------------------------------  -----------------------  ------------------------------------------
hold the worker; give up after 1 hour       112.7                              167 of 290               0.10
hold the worker until the answer comes      156.7                              162 of 290               0.10
park the run; resume when the answer comes  0.0                                0 of 290                 1.63
park the run and notify the person          0.0                                0 of 290                 0.41
[3/3] A deploy inserts a new step at step 12 while 1,000 runs are in flight, 30% of them parked for 1-3 days
how runs meet the new code                 runs failed  runs that silently skipped the new step  days both code paths stay in the code  days old workers keep running
-----------------------------------------  -----------  ---------------------------------------  -------------------------------------  -----------------------------
resume from saved state on the new code    0            829                                      0                                      0
replay the history on the new code         829          0                                        0                                      0
branch on a version marker in the code     0            0                                        3                                      0
pin each run to the version it started on  0            0                                        0                                      3

RESULT: keeping runs in memory finished 82.3% and left 150 per 1,000 half done; retrying from the start finished all of them but redid 1,467 minutes and 835 side effects per 1,000 runs; checkpoints cut that to 31 minutes and 17 effects, and idempotency keys to 0
        holding a worker through approvals kept 156.7 worker-hours per 1,000 runs and lost 162 of 290 waits; parking the run held none and lost none, and a notification cut the median from 1.63 to 0.41 hours
        resuming old runs on new code silently skipped the new step in 829 runs, and replaying with checks failed 829; a version marker or pinning failed none, at the cost of 3 days of both paths in the code or of old workers
```
<!-- demo-output:end -->
## Trade-offs

A durable engine is another service to run, and its rules (deterministic code between steps, effects only inside steps) are easy to break by accident; replay tests in CI that run old journals against new code catch most of it. Recording every step costs storage and a write per step, so steps should be coarse enough to matter: a model call or a tool call, not every line. Idempotency keys only help if the receiving service honours them; for those that do not, a step can look up whether the effect already happened before doing it. Version markers clutter the code until old runs drain, and pinning keeps old workers running for as long as the longest parked run, so cap how long a run may wait.

**Model limits:** crashes arrive at random, once an hour on average, rather than in bursts around deploys; a crash in the second half of an effect step lands after the effect; checkpoints and journal writes cost nothing; approval times come from three fixed bands and a notification divides them by 4; the deploy inserts one step at a fixed position, and a run past it always disagrees with the new code.

## How it's done in production

- [Temporal: workflow definitions](https://docs.temporal.io/workflow-definition) and [versioning in TypeScript](https://docs.temporal.io/develop/typescript/workflows/versioning): determinism, replay, and `patched()` for changing running code
- [Inngest: how functions are executed](https://www.inngest.com/docs/durable-execution/durable-workflows): memoized steps and re-running from the top
- [Cloudflare Workflows: rules of workflows](https://developers.cloudflare.com/workflows/build/rules-of-workflows/): idempotent steps, state only from step results, deterministic step names
- [Restate: durable execution](https://docs.restate.dev/foundations/key-concepts), [DBOS architecture](https://docs.dbos.dev/architecture) and [Workflow SDK: workflows and steps](https://workflow-sdk.dev/docs/foundations/workflows-and-steps): the same idea in other engines
- [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests): what the receiving side of an idempotency key does
- [AWS Step Functions: callback tasks](https://docs.aws.amazon.com/step-functions/latest/dg/callback-task-sample-sqs.html): parking a run until something answers
- [AI SDK: resuming streams](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-resume-streams) and [server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html): following a run from the browser after a reconnect

## Interview angle

1. How would you run an agent task that takes 20 minutes? *Hint:* Not in a request: a durable run that records each step, since a crash every hour finished only 82.3% of in-memory runs. *Follow-up:* What does the browser hold on to?
2. Why is retrying the whole run not enough? *Hint:* It redid 1,467 minutes and 835 side effects per 1,000 runs. *Follow-up:* Which side effects are worst to repeat?
3. What does durable execution actually record? *Hint:* Each step's result; on resume, the code re-runs and finished steps return their record. *Follow-up:* What must the code between steps never do?
4. Checkpoints after each step still sent 17 emails twice per 1,000 runs. Why, and how do you fix it? *Hint:* A crash between the effect and the checkpoint; an idempotency key per effect. *Follow-up:* What if the receiving API has no idempotency keys?
5. How should a run wait three days for an approval? *Hint:* Park it and resume on a signal: 0.0 worker-hours and none lost, against 162 of 290 lost while holding a worker. *Follow-up:* How does the approval reach the run?
6. What happens to runs in flight when you deploy new code? *Hint:* Replay against new code fails 829 runs here, and resuming from state skips the new step silently. *Follow-up:* When would you pin instead of branching on a version?
7. How does the UI show a run started from another tab or device? *Hint:* List runs from the server; subscribe with event ids and resume with `Last-Event-ID`. *Follow-up:* How does the user cancel a run?
8. How would you test that a code change is safe for runs in flight? *Hint:* Replay recorded journals from production against the new code in CI. *Follow-up:* Where do those journals come from, and what do they contain?

## Red flags

- Agent runs that live in a request or a browser tab
- Retrying a whole run after a failure
- Side effects outside steps, or without idempotency keys
- `Date.now()`, random numbers or unordered iteration deciding which step runs next
- A worker held while a run waits for a person
- Deploys that change step order with runs in flight and no version marker
- No way to cancel a run except closing the tab

## Challenges

1. **`replay`**: run a workflow against its journal. The workflow gets `step(name, fn)` and `waitFor(name)`. While the journal has entries, each call must match the next entry's kind and name, and returns its recorded value without calling `fn`; a mismatch, or the workflow finishing with entries left, throws an error whose message contains `non-deterministic`. Past the journal, `step` calls `fn`, records its value and adds the name to `ran`; `waitFor` records and returns the signal's value if `signals` has it, and otherwise parks the run. Return `{ status: "waiting", waitingFor, history, ran }` when parked and `{ status: "done", result, history, ran }` when finished; a step that throws is not recorded and its error propagates.
2. **`effectsOnce`**: wrap an effect so each idempotency key performs it at most once. Keys are 1-255 characters, or throw a `RangeError`. Compare payloads as JSON with object keys sorted. A key seen with a different payload throws an error containing `reused`; a key still `started` throws one containing `in progress`; a `done` key returns its saved result without performing. Otherwise mark the key `started`, perform, save the result as `done` and return it; if the effect throws, forget the key so a retry can perform it, and rethrow.

```bash
npx vitest run --config vitest.challenges.config.ts 110-background-agents-and-durable-runs
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/110-background-agents-and-durable-runs).

## Go further

- [Chapter 53](../../part-14/53-client-resilience-patterns/) (client resilience patterns): retries, backoff and idempotency for single requests
- [Chapter 88](../../part-20/88-ag-ui-event-protocol/) (the AG-UI event protocol): the events a UI follows while a run works and waits
- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync conflicts): journals and replay on the client side
- [Chapter 109](../109-delegated-authority-for-agents/) (delegated authority for agents): the approvals a parked run waits for
