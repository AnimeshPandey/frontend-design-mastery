# 94 · Agent Observability and Cost

> Level: L5 · Part 20 · Builds on: 52, 56, 88

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/94-agent-observability-and-cost/). Bug cases on this topic: [Plan → Act → Observe Loops](https://frontendcasebook.com/agent-loop-plan-act-observe/), [Trace Spans in the Agent Debug Panel](https://frontendcasebook.com/observability-trace-span-ui/), [Subagents for Parallel FE Tasks](https://frontendcasebook.com/subagent-parallel-tasks/).
<!-- casebook:end -->

## The problem

The support agent from the last few chapters is in production, and three questions arrive in the same week. Finance asks what it costs, and the dashboard's number is 16% too high, because three model providers report token usage three different ways. Support asks why some answers take 11 seconds when most take 5, and the latency panel, which adds up span durations, says the runs spent three times as long as they did. And one user's agent twice got stuck calling the same failing tool 29 times in a row, ending the day $5.60 over that user's daily budget. Every one of these is a frontend problem as much as a backend one: the client sees the event stream, shows the cost and progress, and can enforce the budget too.

## How it works

![Diagram: event log, then span tree, then token accounting](diagram.svg)

**Count tokens one way.** Providers disagree about what their numbers mean. In `raw`, provider alpha folds cached prompt tokens into its input count and reasoning into its output count; beta reports cache reads and writes beside a smaller input count; gamma reports reasoning beside a smaller completion count. AG-UI fixes one accounting for the `usage` on `RUN_FINISHED` and `RUN_ERROR`: `inputTokens` and `outputTokens` are totals, and `cachedInputTokens`, `cacheWriteInputTokens` and `reasoningTokens` are parts of them, never additions. `toUsage` translates each provider into it, and `cost` prices each part at its own rate, since a cache read costs a tenth of a fresh input token here and a cache write more than one. Over 3,000 calls, `counted` compares three consumers. Adding input and output as reported misses 59.4% of beta's tokens and 4.5% of gamma's, and still overstates cost by 15.7%, because pricing alpha's and gamma's cache reads as fresh input outweighs the tokens it misses. Adding every count to the totals overstates alpha by 64.9% and cost by 50.8%. Translating first is exact.

**Build a tree, then split time.** `trace` emits an AG-UI event log for a run: steps, a model message, and tool calls that often run in parallel. `spans` turns it into a tree. `attribute` then asks where the time went in three ways. Adding up every span's duration claims 300% of the wall time, because a run contains its steps and a step contains its calls. Subtracting the time covered by children, the usual self time, still claims 107%, because parallel tool calls overlap. Splitting each moment equally among the work running at that moment accounts for exactly 100%. With that, the tail has an answer: the median run takes 5.1 s and the 95th percentile 11.2 s, and in the slowest 5% of runs `searchOrders` takes 45% of the time against 15% overall, while the model's share drops from 72% to 48%. The slow runs are waiting on one tool, not on the model.

**Guard the budget before spending it.** `day` gives 400 users a day of runs, 4% of which loop on a failing tool, and `spend` applies four guards to a $5 daily budget. With no guard, 83 users go over, by up to $5.60. Checking the budget before each run still leaves the same 83 over, because a run that starts under budget can spend far past it. Reserving each call's worst case first (its full prompt at the cache-write rate, the dearest input rate, plus the maximum output) never overspends, but cuts 258 normal runs short, most of them because looping runs ate the budget. Also stopping a run the third time it makes the same tool call ends all 130 loops early, spends $1,070 instead of $1,389, and cuts only 21 normal runs.

## The code

- [`call`, `raw`, `toUsage`, `cost`, `CONSUMERS`, `counted`](agent-observability-and-cost.ts): provider reports, AG-UI token accounting and pricing by part
- [`trace`, `spans`](agent-observability-and-cost.ts): an AG-UI event log for one run, and the span tree built from it
- [`METHODS`, `attribute`](agent-observability-and-cost.ts): three ways to say where the time went
- [`day`, `GUARDS`, `spend`](agent-observability-and-cost.ts): budget guards over a day of runs, some of them stuck in loops

## Run it

```bash
npx tsx chapters/part-20/94-agent-observability-and-cost/demo.ts
npx vitest run 94-agent-observability-and-cost
```

<!-- demo-output:start -->
```text
MODEL: a support agent on three model providers that each report token usage their own way; prices are illustrative
[1/3] 3,000 model calls: what each way of counting reports
consumer                                        tokens off, alpha  tokens off, beta  tokens off, gamma  cost off, all providers
----------------------------------------------  -----------------  ----------------  -----------------  -----------------------
add input and output as reported                +0.0%              -59.4%            -4.5%              +15.7%
add every count to the totals                   +64.9%             +0.0%             +46.9%             +50.8%
translate to AG-UI accounting, price each part  +0.0%              +0.0%             +0.0%              +0.0%
[2/3] 300 traced runs: where did the time go?
method                                    time attributed  share of wall time
----------------------------------------  ---------------  ------------------
add up every span's duration              5208 s           300%
subtract time covered by children         1853 s           107%
split each moment among the work running  1734 s           100%
where the time went  all runs  slowest 5% of runs
-------------------  --------  ------------------
model                72%       48%
tool searchOrders    15%       45%
tool refundQuote     6%        3%
tool getCustomer     1%        1%
orchestration        5%        3%
run overhead         1%        0%
[3/3] 400 users for a day, a budget of $5.00 each
guard                                          spent     users over budget  largest overrun  normal runs refused or cut short  loops stopped
---------------------------------------------  --------  -----------------  ---------------  --------------------------------  -------------
no guard                                       $1389.17  83                 $5.60            0                                 0
check the budget before each run               $1304.08  83                 $2.52            188                               0
reserve each call's worst case first           $1244.27  0                  $0.00            258                               0
reserve, and stop a run repeating a tool call  $1069.83  0                  $0.00            21                                130

RESULT: adding input and output as each provider reports them is off by +15.7% in cost; adding every count is off by +50.8%; translating into AG-UI's accounting first, where cache and reasoning counts are parts of the totals, is exact.
        adding up span durations claims more time than the runs took; splitting each moment among the work running accounts for exactly 100%. The median run takes 5.1 s and the 95th percentile 11.2 s, and in the slowest runs searchOrders takes 45% of the time against 15% overall.
        without a guard 83 users go over budget, by up to $5.60; checking before each run still leaves 83; reserving each call's worst case leaves none but cuts 258 normal runs short; also stopping a run that repeats a tool call ends 130 of 130 loops early, spends $1069.83 instead of $1389.17, and cuts only 21.
```
<!-- demo-output:end -->

## Trade-offs

Translating at the producer keeps every consumer simple, but the translation is per provider and per API version, so it needs tests against recorded provider responses. Splitting time among concurrent work is exact but harder to explain than self time; show the tree, and use the split only for the percentages. Worst-case reservation never overspends but turns away work when the estimate is loose; a tighter estimate, from the prompt's cache hit rate or a lower output cap, cuts fewer runs. Loop detection by repeated tool calls misses loops whose arguments change each time, such as a page number counting up, so keep a step cap as well. Enforcing the budget in the client is convenient for showing it, but the server must enforce it too, because a client can be modified.

**Model limits:** prices and token counts are illustrative, providers differ only in the three ways described, each run has one model, trace timestamps are exact milliseconds with no clock skew, trace events leave out required fields the spans don't read (such as run ids and tool results), steps never overlap within a run and contain the calls made during them (AG-UI treats a step as a label, not a container), the worst case uses a fixed output cap, and loops repeat exactly the same tool call.

## How it's done in production

- [AG-UI: run lifecycle and token usage](https://docs.ag-ui.com/spec/1.0/events/lifecycle): totals and parts, absent versus zero, and which run reports which calls
- [AG-UI: subagents](https://docs.ag-ui.com/spec/1.0/events/subagents): attributing events to a delegated invocation within one run
- [OpenTelemetry: traces](https://opentelemetry.io/docs/concepts/signals/traces/): spans, parents and trace context
- [OpenTelemetry semantic conventions for generative AI](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/README.md), now in their own repository and still at Development status: spans and attributes for [model calls](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/client-inference.md), [tools](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/execute-tool.md) and [agents](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/invoke-agent.md)
- [Brendan Gregg: flame graphs](https://www.brendangregg.com/flamegraphs.html): showing where time goes in a tree of calls

## Interview angle

1. Why do token counts from different model providers not add up? *Hint:* Some fold cached and reasoning tokens into their totals, others report them beside smaller totals; here adding as reported missed 59.4% of one provider's tokens. *Follow-up:* Where should the translation live?
2. Why price cache reads and writes separately? *Hint:* A cache read costs a fraction of a fresh token and a write often costs more; adding input and output as reported overstated cost by 15.7%. *Follow-up:* What do you do when a provider does not report cache writes?
3. What is the difference between an absent count and a zero? *Hint:* Absent means not reported, zero means reported as zero; a consumer must not read one as the other. *Follow-up:* How would you show unknown cost in a dashboard?
4. Why did adding up span durations give 300% of the run's time? *Hint:* Parent spans contain their children, and parallel children overlap. *Follow-up:* Why does self time still give 107%?
5. How would you find out why the slowest runs are slow? *Hint:* Attribute each run's time to the work running, then compare the slowest 5% with all runs; one tool went from 15% to 45%. *Follow-up:* How would you alert on it?
6. How do you keep an agent inside a budget? *Hint:* Reserve each call's worst case before making it; a check before each run let 83 users overspend. *Follow-up:* How would you make the estimate tighter?
7. How do you stop a runaway agent loop? *Hint:* Stop a run that repeats the same tool call, and cap steps for loops that vary their arguments. *Follow-up:* What should the user see when it happens?
8. Should the budget be enforced in the client or the server? *Hint:* Both: the client shows and anticipates it, the server enforces it because clients can be modified. *Follow-up:* How do they stay in agreement during a stream?

## Red flags

- Summing whatever token fields a provider returns
- One price for all input tokens, cached or not
- Treating a missing count as zero
- Latency dashboards that add up nested span durations
- Checking a budget only before a run starts
- No limit on how many times an agent can repeat a tool call

## Challenges

1. **`traceTree`**: build a span tree from an AG-UI event log: runs, steps, subagents (announced or inferred from `subagentRunId`), messages and tool calls, each nested under its owner's innermost open step; close everything on `RUN_FINISHED` or `RUN_ERROR`, close subagents on `SUBAGENT_FINISHED` or `SUBAGENT_ERROR`, and leave spans of a cut-off log open at its last timestamp.
2. **`threadCost`**: price a thread from its runs' `usage`: count each run once (a `RUN_ERROR` after `RUN_FINISHED` marks it failed but adds nothing), price each part at its own rate, and leave out entries that break the accounting (no price, a missing total, a wrong `totalTokens`, parts larger than their totals), reporting each problem.

```bash
npx vitest run --config vitest.challenges.config.ts 94-agent-observability-and-cost
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-20/94-agent-observability-and-cost).

## Go further

- [Chapter 52](../../part-14/52-frontend-observability/) (frontend observability): traces and metrics from the browser
- [Chapter 56](../../part-14/56-slos-and-error-budgets/) (SLOs and error budgets): turning latency percentiles into targets
- [Chapter 88](../88-ag-ui-event-protocol/) (AG-UI event protocol): the events the trace is built from
- [Chapter 89](../89-tool-calls-and-human-in-the-loop/) (tool calls and human in the loop): approvals for the calls a budget guard lets through
