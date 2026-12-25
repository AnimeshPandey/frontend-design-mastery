# 105 · Context Engineering and Prompt Caching

> Level: L5 · Part 22 · Builds on: 91, 94, 06

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/105-context-engineering-and-prompt-caching/). Bug cases on this topic: [Per-Session Cost Caps in the UI](https://frontendcasebook.com/cost-cap-token-budget/), [Sliding Memory vs Summarize-and-Compact](https://frontendcasebook.com/memory-window-summarize/), [Context Window Budget for FE Tasks](https://frontendcasebook.com/context-window-budget/), [Showing Context Budget Without Anxiety](https://frontendcasebook.com/token-budget-ui-meter/).
<!-- casebook:end -->

## The problem

A support copilot sends the model 6,000 tokens of tool definitions and a 3,500-token system prompt on every turn, then the whole conversation so far. Providers cache prompts by prefix: if a request starts with exactly the same tokens as a recent one, the model skips most of the work for that part, and those tokens typically cost a tenth of the price or less. A prompt that changes near the top gets none of that.

Three habits made the copilot slower and more expensive than it needed to be:

- **The current time sat at the top of the system prompt.** Every request differed from the previous one in its second block, so nothing was ever read from the cache. Each request still paid the 1.25x price of writing a cache entry: $1038 per 1,000 conversations, against $830 with caching switched off.
- **The context was filled newest first.** For questions that needed older messages, tool results or documents, dropping the oldest first answered 0.8% correctly. Sending all 182,682 tokens answered only 72.6%, because models use long contexts less reliably, and cost $548 per 1,000 questions.
- **An agent cleared old tool results at every step** to keep its prompt small. Each clear changed a block five steps back, so every step rewrote most of the cache: $4.99 a run, more than twice the $2.36 of keeping everything.

Context engineering is deciding which tokens go into each request and in what order. Prompt caching is what makes the order a cost and latency decision, not only a quality one.

## How it works

![Diagram: stable prefix, then token budget, then cache-aware clearing](diagram.svg)

**Keep the prefix byte-stable.** `prefixCache` models how providers cache: a request is a sequence of blocks (tools, then system, then messages), and a cache entry exists only where a **cache breakpoint** wrote one. Each breakpoint looks back up to 20 blocks for a live entry; the longest match is read at 0.1x, the rest up to the breakpoint is written at 1.25x, and an entry lives 5 minutes, renewed on every hit. `layout` runs 2,000 conversations through five prompt layouts:

- **No caching** costs $830 per 1,000 conversations, with a median **time to first token** of 1.90 s.
- **The time at the top of the system prompt** reads 0.0% and costs $1038: unstable prompts with caching on cost more than no caching.
- **Tools listed in a new order on 30% of requests** (a tool list built from an unordered set, or filtered per user each turn) reads 52.9%. A change to tools invalidates everything after them.
- **A stable prefix, with the time in the latest message**, reads 75.4% at $318 and a median first token of 0.54 s.
- **A 1-hour cache** costs 2x to write but survives the 15% of gaps that last 6-40 minutes: 88.5% read at $265, and a 95th-percentile first token of 0.99 s instead of 3.66 s with no caching.

The general rule is chapter 06's cache key: anything that varies per request (time, user name, a request id, retrieved documents) goes after the stable part, never before it.

**Spend a token budget on what the question needs.** `histories` builds 500 questions over 80 messages, tool results and documents, each question needing 3 of them. `pack` fills a 30,000-token budget four ways:

- **Everything, no budget** includes every needed item but answers 72.6%. The model applies **context rot**: accuracy falls as the context grows, which Chroma measured across 18 models and the "lost in the middle" paper found for facts placed mid-context.
- **Newest first** answers 0.8%, because the needed items are spread through the history.
- **Most relevant first**, by a noisy retrieval score, answers 80.9%.
- **The most relevant in full, the rest as summaries** (each a tenth of the size, keeping the needed fact 60% of the time) answers 86.4% at $118 per 1,000 questions.

This is the knapsack problem from the second challenge: each item can go in full, as a summary, or not at all.

**Clear old tool results in batches.** `agentRun` follows 300 agent runs of 60 steps with a breakpoint after the system prompt and one at the end. Long agent runs need **tool result clearing** or **compaction** (replacing the history with a summary), but both change the prefix:

- **Keeping everything** reads 95.5% from the cache, reaches 179,997 tokens and compacts 0.92 times a run, at $2.36.
- **Clearing results older than 5 steps at every step** keeps the prompt at or under 75,717 tokens but changes it every step, so after the first few steps only the tools and system prompt are read: 32.1%, $4.99 a run.
- **Clearing all but the last 5 results once past 100,000 tokens** pays for one rewrite per clear: 92.4% read, $1.99, and no compaction.

Anthropic's context-editing API exists for this: clearing starts past a token threshold, and a minimum amount to clear makes each cache rewrite worth it.

## The code

- [`prefixCache`, `cost`, `ttftMs`](context-engineering-and-prompt-caching.ts): a prefix cache with breakpoints, a 20-block lookback and a lifetime renewed on hits
- [`conversations`, `LAYOUTS`, `layout`](context-engineering-and-prompt-caching.ts): prompt layouts and what each reads from the cache
- [`histories`, `PACKING`, `pack`, `packing`, `quality`](context-engineering-and-prompt-caching.ts): filling a token budget
- [`agentRuns`, `CLEARING`, `agentRun`, `agent`](context-engineering-and-prompt-caching.ts): clearing tool results against the cache

## Run it

```bash
npx tsx chapters/part-22/105-context-engineering-and-prompt-caching/demo.ts
npx vitest run 105-context-engineering-and-prompt-caching
```

<!-- demo-output:start -->
```text
MODEL: a support copilot with 6,000 tokens of tools and a 3,500-token system prompt; input $3 per million tokens, cache writes 1.25x (5 minutes) or 2x (1 hour), cache reads 0.1x
[1/3] 2,000 conversations of 4-20 turns; 15% of gaps between turns last 6-40 minutes
prompt layout                                     prompt tokens read from cache  input cost per 1,000 conversations  time to first token, median  95th percentile
------------------------------------------------  -----------------------------  ----------------------------------  ---------------------------  ---------------
no caching                                        0.0%                           $830                                1.90 s                       3.66 s
the current time at the top of the system prompt  0.0%                           $1038                               1.90 s                       3.66 s
tools listed in a new order on 30% of requests    52.9%                          $533                                0.83 s                       3.10 s
stable prefix, the time in the latest message     75.4%                          $318                                0.54 s                       2.29 s
stable prefix, 1-hour cache                       88.5%                          $265                                0.50 s                       0.99 s
[2/3] 500 questions over a history of 80 messages, tool results and documents; each needs 3 of them; budget 30,000 tokens
what goes into the context                    answered correctly  tokens sent per question  input cost per 1,000 questions
--------------------------------------------  ------------------  ------------------------  ------------------------------
everything, no budget                         72.6%               182,682                   $548
newest first                                  0.8%                37,245                    $112
most relevant first                           80.9%               39,450                    $118
most relevant in full, the rest as summaries  86.4%               39,460                    $118
[3/3] 300 agent runs of 60 steps; 30% of tool results are 4,000-15,000 tokens; a breakpoint after the system prompt and one at the end
old tool results                                      input cost per run  prompt tokens read from cache  largest prompt  compactions per run
----------------------------------------------------  ------------------  -----------------------------  --------------  -------------------
keep everything, compact at 180,000 tokens            $2.36               95.5%                          179,997         0.92
clear results older than 5 steps, every step          $4.99               32.1%                          75,717          0.00
clear all but the last 5 results past 100,000 tokens  $1.99               92.4%                          99,997          0.00

RESULT: the current time at the top of the system prompt read nothing from the cache and cost $1038 per 1,000 conversations, more than $830 with no caching; a stable prefix read 75.4% at $318, and a 1-hour cache 88.5% at $265 with a 95th-percentile first token at 0.99 s instead of 3.66 s
        sending all 182,682 tokens answered 72.6% correctly; newest first answered 0.8%, most relevant first 80.9%, and summaries for the rest 86.4% at $118 per 1,000 questions instead of $548
        clearing old tool results at every step changed the prefix every step, read 32.1% from the cache and cost $4.99 a run, more than keeping everything at $2.36; clearing in batches past 100,000 tokens read 92.4%, cost $1.99 and never compacted
```
<!-- demo-output:end -->
## Trade-offs

A stable prefix means the system prompt cannot greet the user by name or mention the time, and tools cannot be filtered per user without fixing their order; per-user facts move into a later message. A 1-hour cache writes at 2x the input price instead of 1.25x and pays off only when people come back after more than 5 minutes. Summaries are cheap to send but lose detail, and producing them costs a model call. Relevance ranking needs a retriever that can be wrong. Clearing tool results saves tokens but the agent may need a cleared result again and must fetch it, so it suits results that can be re-read, like files and search results.

**Model limits:** one conversation per cache, so the tools and system prompt are never shared across users as they are in production; prices and multipliers from one provider's list; a linear accuracy penalty for context length that ignores where a fact sits; relevance as a noisy score, not a real retriever; summaries that keep a needed fact at a fixed rate; time to first token as a linear function of uncached tokens, with cached tokens at a tenth of the weight; no output tokens except the compaction summary.

Provider facts change often. The ones this model relies on, as published in December 2026:

| | Anthropic | OpenAI |
|---|---|---|
| How caching starts | `cache_control` on a block, or once on the request for automatic caching | On by default; on GPT-5.6 and later from 1,024 tokens, with optional explicit breakpoints |
| Prefix order | tools, then system, then messages | the whole rendered prefix, tools and history included, must match |
| Lifetime | 5 minutes, renewed on each hit; 1 hour optional | 30 minutes or 12 hours on newer models |
| Price | writes 1.25x (5 minutes) or 2x (1 hour), reads 0.1x, or 0.05x on Opus and Sonnet 5.5 and later and 0.025x on Fable and Mythos 5.1 and later | on newer models, reads 0.1x on most and writes 1.25x (30 minutes) or 2.5x (12 hours); no write charge on older ones |
| Usage fields | `cache_creation_input_tokens`, `cache_read_input_tokens` | `cached_tokens`, `cache_write_tokens` |

## How it's done in production

- [Anthropic: prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching): breakpoints, the 20-block lookback, lifetimes, prices and what invalidates each level
- [OpenAI: prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching): automatic caching, `prompt_cache_key` and cached-token usage
- [Anthropic: effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents): compaction, note-taking, sub-agents and just-in-time retrieval
- [Anthropic: context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing): clearing tool results past a threshold, and why it invalidates the cache
- [vLLM: automatic prefix caching](https://docs.vllm.ai/en/latest/design/prefix_caching.html): KV blocks identified by a hash of the parent block and the block's tokens
- [Chroma: context rot](https://www.trychroma.com/research/context-rot): 18 models degrading with input length, even on simple tasks
- [Lost in the middle](https://arxiv.org/abs/2307.03172): long-context models use facts at the start and end best

## Interview angle

1. Why can turning on prompt caching make an app more expensive? *Hint:* Writes cost 1.25x; with the time at the top of the system prompt nothing was read, so 1,000 conversations cost $1038 instead of $830. *Follow-up:* How would you find which block breaks the prefix?
2. Where does per-request data go in a prompt? *Hint:* After the stable part: tools, then system, then history, then the latest message with the time and user details. *Follow-up:* What if tools must differ per user?
3. When is a 1-hour cache worth its 2x write price? *Hint:* When people come back after more than 5 minutes; here it raised reads from 75.4% to 88.5% and cut the 95th-percentile first token to 0.99 s. *Follow-up:* What would you measure to decide?
4. Why not send the whole history if the model's window fits it? *Hint:* Sending 182,682 tokens answered 72.6%, a 30,000-token budget with summaries 86.4%, at $118 instead of $548 per 1,000 questions. *Follow-up:* How would you test whether a needed fact survives summarising?
5. How does a frontend help keep the prefix stable? *Hint:* It assembles or sends the request: stable ordering of tools and attachments, no timestamps or ids in system text. *Follow-up:* Which test catches a regression?
6. How would you keep a 60-step agent inside its context window? *Hint:* Clear old tool results or compact, in batches: clearing every step cost $4.99 a run, batches past 100,000 tokens $1.99. *Follow-up:* Which results should never be cleared?
7. What does a cache breakpoint's lookback limit mean for tool-heavy turns? *Hint:* A turn that adds 20 or more blocks finds no earlier entry unless another breakpoint sits closer; on the Claude API a run of parallel tool calls, or of their results, counts as one block. *Follow-up:* Where would you place the four breakpoints?
8. How do you show caching in your cost dashboard? *Hint:* Record read, write and uncached tokens per request from the usage fields, as chapter 94 records token usage. *Follow-up:* What alert would catch a prefix that stopped hitting?

## Red flags

- A timestamp, user name or request id near the top of the system prompt
- Tool lists built from an unordered set or filtered per request
- Caching switched on with no metric for tokens read from the cache
- Filling the context newest first for questions about older material
- Sending the whole history because it fits
- Clearing or rewriting earlier context on every turn

## Challenges

1. **`cacheUsage`**: given requests with a time, an optional lifetime (300 s by default) and blocks, some marked as breakpoints, return the tokens read, written and sent uncached for each. Blocks match when both id and token count match. Each breakpoint looks back at most 20 blocks, itself included, for a live entry; the longest one found is read, and every entry found is renewed. Each breakpoint whose prefix reaches the minimum (1,024 tokens by default) writes or renews an entry; an entry never expires earlier than it already would. Tokens up to the last such breakpoint that were not read are written; the rest are uncached. More than 4 breakpoints is a `RangeError`.
2. **`packContext`**: choose, for each item, the full text, its summary or nothing, to get the most value within the token budget. Pinned items always go in full, and a budget too small for them is a `RangeError`. Return the choices in history order, the tokens used and the value; among equal values, use fewer tokens.

```bash
npx vitest run --config vitest.challenges.config.ts 105-context-engineering-and-prompt-caching
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/105-context-engineering-and-prompt-caching).

## Go further

- [Chapter 91](../../part-20/91-shared-agent-state/) (shared agent state): snapshots and deltas, the same trade between resending and patching
- [Chapter 94](../../part-20/94-agent-observability-and-cost/) (agent observability and cost): token usage accounting, including cached and cache-write tokens
- [Chapter 06](../../part-02/06-http-cache-headers/) (HTTP caching): cache keys, lifetimes and what makes a response uncacheable
- [SGLang's RadixAttention](https://lmsys.org/blog/2024-01-17-sglang/): sharing cached prefixes across requests in a radix tree
