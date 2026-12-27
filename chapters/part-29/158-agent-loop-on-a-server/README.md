# 158 · The Agent Loop On A Server

> Level: L5 · Part 29 · Builds on: 87, 89

## The problem

An agent feature is a `while` loop: call the model, and while it asks for a tool, run the tool and call it again. On a laptop that loop is ten lines. On a server it runs for many people at once, and every way it can go wrong costs money. In the demo's invented traffic of 1,000 requests, the plain loop answered 870 of the 963 people who stayed, left 31 runs that never ended. The simulation stops such a run after 100 model calls, where a real one would go on. Even so, those runs account for most of its 149 million input tokens.

## How it works

![Diagram: check the guards, then call the model, then run the tool with a timeout](diagram.svg)

The tool's result, or its error, goes back into the history and the loop starts again.

`runLoop` plays one request. The model is a script, so a run is repeatable. Each turn sends the whole history again, so input tokens grow with every step: the first turn costs 3,000 tokens, and each later one 800 more than the one before. Before each call the loop checks the user, the step count and the budget. After the call it checks for repetition, runs the tool with a timeout and decides what to do with a failure.

| Guard | What it stops | In the demo |
|---|---|---|
| Errors go back to the model | One failed tool ending the whole run | Flaky tools are retried and the answer arrives |
| Step limit | A loop that never ends | 100 model calls becomes 12 |
| Repeated call check | Going in circles, caught early | Stops after 4 model calls |
| Tool timeout | A tool that hangs holding the request | The longest run falls from 614 s to 24 s |
| Token budget | A history that grows faster than expected | Never reached in this traffic |
| Cancel on disconnect | Paying for an answer nobody will read | No model call starts after the user leaves |

`summarise` runs the traffic through one set of limits, and the demo does that for each entry of `LOOPS`. Telling the model about errors raised the answers from 870 to 932 and cut input tokens to 20.86 million, because the step limit ended the runaway runs. The other guards kept the same 932 answers for 17.44 million.

The token budget never fires here: twelve steps cost at most 88,800 tokens, below the 120,000 allowed. It is there for histories that grow faster than this one, such as large tool results.

Stopping is not the end of the job. A real handler says which limit was hit, returns what it has and records it, so that someone can tell a limit that is too low from a model that is stuck.

## The code

- [`runLoop`](agent-loop-on-a-server.ts): one request, turn by turn, with the guards in `Limits`
- [`LOOPS`](agent-loop-on-a-server.ts): the three loops compared
- [`traffic`](agent-loop-on-a-server.ts) and [`summarise`](agent-loop-on-a-server.ts): a seeded mix of requests and what each loop does with it

## Run it

```bash
npx tsx chapters/part-29/158-agent-loop-on-a-server/demo.ts
npx vitest run chapters/part-29/158-agent-loop-on-a-server
```

<!-- demo-output:start -->
```text
MODEL: 1,000 requests to a server that runs an agent loop, with an invented mix of trouble
[1/2] What each loop does with the same traffic
loop                                        answered (of those who stayed)  runs that never end  input tokens (millions)  spent after the user left (millions)  longest run (s)
------------------------------------------  ------------------------------  -------------------  -----------------------  ------------------------------------  ---------------
while the model asks for a tool             870 of 963                      31                   149.05                   1.19                                  614            
errors go back to the model, 12 steps       932 of 963                      0                    20.86                    1.19                                  614            
plus repeat check, timeout, budget, cancel  932 of 963                      0                    17.44                    0.00                                  24             
[2/2] One run where the model keeps repeating a call
loop                                        stopped by              model calls  input tokens
------------------------------------------  ----------------------  -----------  ------------
while the model asks for a tool             hit the simulation cap  100          4260000     
errors go back to the model, 12 steps       step limit              12           88800       
plus repeat check, timeout, budget, cancel  same call repeated      4            16800       

RESULT: A bare loop answered 870 of 963 and left 31 runs that never end.
        With all the guards it answered 932, used 88% fewer input tokens and started no model call after a user left.
```
<!-- demo-output:end -->

## Trade-offs

- A low step limit ends real work early. Set it from the distribution of successful runs, and log every stop.
- A repeat check that compares names and arguments misses a loop that changes a word each time. The step limit catches that one.
- A short tool timeout turns slow but working tools into failures. Give each tool its own, and move long work to a background job (chapter 110).
- A repeat check also stops honest polling, such as asking whether a job has finished.
- Returning errors to the model helps it recover and can also invite it to keep trying. Say in the error whether a retry can help.
- Cancelling on disconnect saves money, and is wrong for work the user expects to find later.

**Model limits:** the model is a script, so nothing here shows how often a real model loops or recovers. A tool that hits its timeout is skipped and the run still counts as answered, although the answer lacks that data. Without a timeout the same tool returns after 600 seconds. The check for a departed user runs between steps, so a call or tool already running is not aborted: a real handler passes an `AbortSignal` to both. There is no prompt caching, which makes resent history much cheaper on real APIs. The traffic is invented: 3% of runs loop, 6% meet a flaky tool, 2% a slow one and 4% are left by the user. Token and time costs are invented round numbers, tools run one at a time, and no run crashes. The point is the shape: history makes each turn dearer, so a few unbounded runs outweigh hundreds of normal ones.

## How it's done in production

- [Claude docs: How tool use works](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works): the loop as a `while` on `stop_reason`, and the reasons it ends.
- [Anthropic: Building effective agents](https://www.anthropic.com/research/building-effective-agents): stopping conditions such as a maximum number of iterations.
- [OWASP LLM10:2025 Unbounded Consumption](https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/): why limits on requests and resources are a security control.
- [Node.js: AbortController and AbortSignal](https://nodejs.org/docs/latest-v24.x/api/globals.html): `AbortSignal.timeout` and how to pass cancellation down to calls in flight, which this model does not do.

## Interview angle

1. What ends an agent loop? *Hint:* the model finishing, a step limit, a budget, a repeated call, an error or the user leaving. *Follow-up:* which of these does the user hear about?
2. Why does the tenth model call cost more than the first? *Hint:* each call sends the whole history again, so input grows with every step. *Follow-up:* what changes with prompt caching?
3. A tool throws. What should the loop do? *Hint:* hand the error to the model when it can act on it, and fail the run when it cannot. *Follow-up:* which errors should never go to the model?
4. The user closes the tab in the middle of a run. What happens? *Hint:* nothing stops by itself: pass an AbortSignal and check between steps. *Follow-up:* what about a tool that has already sent an email?
5. How would you choose the step limit? *Hint:* look at the step counts of runs that succeeded and set it above almost all of them. *Follow-up:* what do you alert on?
6. One customer's runs use most of the budget. What do you do? *Hint:* limits per request do not limit a customer, so add one per customer or tenant. *Follow-up:* what happens to their request when they hit it?
7. The model can ask for several tools at once. What changes? *Hint:* run only independent calls together, cap how many and report each result or failure. *Follow-up:* which tools must not run in parallel?
8. How do you test the loop without a model? *Hint:* script the worst behaviour you can think of: looping, failing tools, a tool that hangs. *Follow-up:* what still needs a real model?

## Red flags

- A `while (true)` around the model call with no limit.
- A tool error that ends the request with a 500.
- No timeout on tools because they are usually fast.
- Cost watched per request and never per task.
- The stop reason thrown away, so a cut off answer looks finished.

## Challenges

1. **`isRepeating`**: it takes a list of calls, each `{ name, args }`, and a number `n`. Return true when the last `n` calls have the same name and arguments, whatever the order of the keys. With fewer than `n` calls, return false.
2. **`fitHistory`**: it takes messages, each `{ id, kind, tokens }`, and a maximum. While the total is over the maximum, set the oldest `tool_result` to 10 tokens, standing for a short note that it was removed. Keep every message in place, never change the newest `tool_result` and return a new array. If it still does not fit, throw an error that says `cannot fit`. On a real API, changing earlier messages also breaks the cached prefix.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/158-agent-loop-on-a-server).

## Go further

Chapter 89 covers tool calls and approvals, chapter 105 what goes into the context, chapter 110 runs that must survive a crash, and chapter 111 limits at a model gateway.
