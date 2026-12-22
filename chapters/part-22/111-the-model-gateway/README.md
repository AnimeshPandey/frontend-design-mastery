# 111 · The Model Gateway

> Level: L5 · Part 22 · Builds on: 47, 53, 94, 87

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/111-the-model-gateway/). Bug cases on this topic: [Degraded Mode When the Model Is Down](https://frontendcasebook.com/fallback-model-degraded/).
<!-- casebook:end -->

## The problem

A B2B product calls model providers from a dozen features: chat, search answers, summaries, agents. At first each feature called the provider directly with a shared key. Then three things happened in one month:

- **One tenant's agent flooded the provider.** From minute 3 to minute 6 it sent three 80,000-token requests a second, the shared rate limit ran dry, and 286 of 4679 requests from the other 39 tenants were refused.
- **The provider had a bad day.** Three incidents of 10-40 minutes failed 80% of calls, and the product passed all 529 failed requests straight to users.
- **A new proxy in front of the API buffered responses.** Streaming answers showed their first word after 5.47 s instead of under a second, and people left before reading anything.

The fix was one service between the product and its providers: a model gateway. It is chapter 47's backend for frontend, specialised for model calls, and it is where chapter 94's cost and observability numbers come from.

## How it works

![Diagram](diagram.svg)

**Limit each tenant by tokens, not requests.** Providers limit by tokens: Anthropic uses a token bucket for requests, input tokens and output tokens per minute, refilled continuously, and OpenAI warns that an output limit set too high can cause rate-limit errors. `limit` replays 10 minutes of traffic four ways:

- **No limit in the gateway** lets the busy tenant drain the provider: 286 requests from other tenants refused, and 705 429s from the provider.
- **One shared bucket** at the provider's limit moves those refusals into the gateway (0 429s) but refuses the same 286: it is not fair, only earlier.
- **60 requests a minute per tenant** still refuses 286, because one request can carry 80,000 tokens.
- **A token bucket per tenant**, each refilled at twice its fair share, refuses 0 of the other tenants' requests and 532 of the busy tenant's 621.

The gateway charges an estimate when a request starts (input tokens plus `max_tokens`) and settles on the actual usage when it ends, returning what was not used. Its 429s carry `retry-after`, like the provider's rate-limit 429s.

**Fall back on failure, and stop calling a provider that keeps failing.** `fallback` sends 10,000 requests through a day with three incidents:

- **Returning the primary's error** fails 529 requests.
- **Retrying the primary 3 times** with backoff fails 222 and wastes 1,436 calls on a provider that is already overloaded, which is how retries turn an incident into a longer one.
- **Falling back to a second provider after one failure** fails 4, and 549 answers come from the second provider.
- **Adding a circuit breaker**, which skips the primary for 60 s after 5 failures in 60 s, fails 2 and cuts wasted calls from 549 to 334.

A 429 and Anthropic's 529 mean different things: a 429 is your limit, so wait for `retry-after` or move the request to other capacity; a 529 (a 503 at OpenAI) is the provider overloaded for everyone, so go elsewhere. The second provider's model gives different answers, so fallbacks are configured per feature, with evaluations (chapter 113) for each pair. LiteLLM, OpenRouter, Cloudflare AI Gateway and Agent Router (formerly Envoy AI Gateway) all do ordered fallbacks; LiteLLM also cools down a deployment after repeated failures.

**Stream through every hop without buffering.** `stream` sends 1,000 answers to people who may leave if nothing appears for 5 s:

- **Waiting for the whole answer** shows the first token after 15.06 s, and 309 per 1,000 people leave first.
- **A proxy that buffers 8 KB at a time** shows it after 5.47 s; 298 leave.
- **Flushing each event**, with `Cache-Control: no-transform` so intermediaries must not compress or rewrite the stream (RFC 9111) and `X-Accel-Buffering: no` for nginx, whose `proxy_buffering` is on by default, shows it after 0.94 s; nobody leaves blank.
- **Cancelling the model call when the person leaves** cuts tokens generated for nobody from 51.0 to 0.0 per answer.

The lab runs a real `node:http` proxy that gzips a stream of 20 events, one every 100 ms. Without a flush, Chromium, Firefox and WebKit all see the first event only when the stream ends, after about 2 seconds; with a flush after each event, or with `no-transform` honoured, the first event arrives after about 100 ms.

**Measure everything once, in one place.** Because every call goes through it, the gateway records tokens, cost, latency to first token and errors per tenant, feature and model, keeps provider keys off clients, and is the place for prompt caching (chapter 105) and redaction. Caching whole answers is rarely safe: two requests that look the same can need different answers for different users.

## The code

- [`traffic`, `LIMIT`, `limit`](the-model-gateway.ts): rate limiting tenants
- [`requests`, `FALLBACK`, `fallback`](the-model-gateway.ts): retries, fallbacks and a circuit breaker
- [`streams`, `STREAM`, `stream`](the-model-gateway.ts): streaming through proxies, and cancelling when people leave
- [lab](the-model-gateway.lab.spec.ts): a real compressing proxy in all three engines

## Run it

```bash
npx tsx chapters/part-22/111-the-model-gateway/demo.ts
npx vitest run 111-the-model-gateway
npx playwright test 111-the-model-gateway
```

<!-- demo-output:start -->
```text
MODEL: a gateway between an app's 40 tenants and its model providers; the provider allows 60,000 tokens a second, refilled continuously
[1/3] 10 minutes of traffic; from minute 3 to minute 6 one tenant sends three 80,000-token requests a second
how the gateway limits tenants                   other tenants' requests refused  the busy tenant's requests refused  429s from the provider
-----------------------------------------------  -------------------------------  ----------------------------------  ----------------------
no limit in the gateway                          286 of 4679                      419 of 621                          705
one shared token bucket at the provider's limit  286 of 4679                      419 of 621                          0
60 requests a minute per tenant                  286 of 4679                      419 of 621                          404
a token bucket per tenant                        0 of 4679                        532 of 621                          0
[2/3] 10,000 requests over a day; the primary provider has three incidents of 10-40 minutes where it fails 80% of calls
what the gateway does on a failure                                requests failed  calls wasted on a failing provider  answers from the second provider  p95 seconds
----------------------------------------------------------------  ---------------  ----------------------------------  --------------------------------  -----------
call the primary; return its error                                529              529                                 0                                 4
retry the primary 3 times, backing off 1, 2 and 4 s               222              1,436                               0                                 6
fall back to a second provider after one failure                  4                549                                 549                               5
the same, skipping the primary for 60 s after 5 failures in 60 s  2                334                                 595                               4
[3/3] 1,000 streamed answers of 200-1,500 tokens at 60 tokens a second; people who see nothing for 5 s may leave
how the gateway streams                                   median seconds to first token  p95 seconds to first token  people who left before seeing anything, per 1,000  tokens generated after the person left, per answer
--------------------------------------------------------  -----------------------------  --------------------------  -------------------------------------------------  --------------------------------------------------
the gateway waits for the whole answer                    15.06                          24.97                       309                                                192.9
a proxy in front buffers 8 KB at a time                   5.47                           6.00                        298                                                189.1
no-transform, no proxy buffering, each event flushed      0.94                           1.45                        0                                                  51.0
the same, cancelling the model call when the user leaves  0.94                           1.45                        0                                                  0.0

RESULT: without a per-tenant limit 286 of 4679 requests from other tenants were refused while one tenant flooded the provider; 60 requests a minute still refused 286, because one request can be 80,000 tokens; a token bucket per tenant refused 0
        returning the primary's errors failed 529 requests; retrying failed 222 and wasted 1,436 calls; falling back failed 4, and skipping the primary while it failed cut wasted calls from 549 to 334
        waiting for the whole answer showed the first token after 15.06 s, and a proxy buffering 8 KB after 5.47 s; flushing each event showed it after 0.94 s, and cancelling the model call when people left cut tokens nobody read from 51.0 to 0.0 an answer
```
<!-- demo-output:end -->
## Trade-offs

A gateway is one more hop and one more service on the critical path of every AI feature; it has to be as available as the providers behind it, and it adds a few milliseconds. Per-tenant buckets need a fair-share policy someone owns, and overcommitting (twice the fair share here) assumes not every tenant is busy at once. Fallbacks trade failures for different answers, so a feature that depends on one model's behaviour may prefer to fail. Circuit breakers need thresholds tuned per provider, or they open on noise. Cancelling on disconnect saves tokens but loses the answer if the person was only reconnecting; for long runs, chapter 110's durable runs are the better fit.

**Model limits:** one provider bucket with a 1-minute capacity; tenants send at fixed rates; incidents fail 80% of calls and other failures are independent; a failed call takes 1 s and a successful one 4 s; streams produce 60 tokens a second at 30 bytes a token; people leave at 5 s with a fixed probability, or partway through at random.

## How it's done in production

- [Anthropic: rate limits](https://platform.claude.com/docs/en/api/rate-limits) and [errors](https://platform.claude.com/docs/en/api/errors): token buckets, rate-limit headers, and 429 versus 529
- [OpenAI: rate limits](https://platform.openai.com/docs/guides/rate-limits): request and token limits, and why too high an output limit can trigger them
- [LiteLLM: reliability](https://docs.litellm.ai/docs/proxy/reliability) and [proxy](https://docs.litellm.ai/docs/simple_proxy): fallbacks, retries and cooldowns in an open-source gateway
- [OpenRouter: provider routing](https://openrouter.ai/docs/features/provider-routing): ordering, fallbacks and sorting by price, throughput or latency
- [Cloudflare AI Gateway](https://developers.cloudflare.com/ai-gateway/), its [fallbacks](https://developers.cloudflare.com/ai-gateway/configuration/fallbacks/) and [caching](https://developers.cloudflare.com/ai-gateway/features/caching/): a managed gateway
- [Agent Router](https://theagentrouter.ai/docs/), formerly Envoy AI Gateway, and its [provider fallback](https://theagentrouter.ai/docs/capabilities/traffic/provider-fallback): a gateway built on Envoy
- [nginx: proxy module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) and [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111): `proxy_buffering`, `X-Accel-Buffering` and `no-transform`

## Interview angle

1. Why put a gateway between your app and model providers? *Hint:* Keys off clients, per-tenant limits, fallbacks, streaming done right, and one place to measure tokens and cost. *Follow-up:* What would you not put in it?
2. How would you rate limit tenants of an AI feature? *Hint:* Token buckets per tenant: 0 refusals for other tenants, against 286 with 60 requests a minute. *Follow-up:* How do you charge for output tokens you cannot know in advance?
3. What is the difference between a 429 and a 529? *Hint:* Your limit against the provider's overload; wait for `retry-after`, or go elsewhere. *Follow-up:* What does a spend-cap 429 change?
4. Why not just retry failed model calls? *Hint:* Retries failed 222 and wasted 1,436 calls during incidents; a fallback failed 4. *Follow-up:* When is a fallback model the wrong answer?
5. What does a circuit breaker add to fallbacks? *Hint:* It stops calling a failing provider: wasted calls fell from 549 to 334. *Follow-up:* How does it decide to try the primary again?
6. Your streaming answers arrive all at once in production but not locally. Why? *Hint:* A proxy buffering or compressing: 5.47 s to first token instead of 0.94 s; the lab shows a gzip proxy holding events for 2 seconds. *Follow-up:* Which headers fix it, and which hop ignores them?
7. Should a gateway cache model responses? *Hint:* Prompt-prefix caching yes; whole answers rarely, because the same text can need different answers per user. *Follow-up:* Where would answer caching be safe?
8. What should happen when the user closes the tab mid-answer? *Hint:* Cancel the model call: 51.0 tokens per answer generated for nobody. *Follow-up:* How do you tell a close from a reconnect?

## Red flags

- Provider keys in the browser or mobile app
- Rate limits in requests per minute for calls that vary 100-fold in size
- Unlimited retries against an overloaded provider
- Silent fallback to a model nobody evaluated for that feature
- Streams that pass through a compressing or buffering proxy
- Model calls that keep generating after the user has gone
- Cost per tenant computed from invoices instead of per request

## Challenges

1. **`tokenBucket`**: a bucket of `size` tokens refilled at `rate` tokens a second, starting full at the first time it sees. `take(now, cost)` refills to `now` (never backwards in time), then takes the tokens and returns `{ ok: true, remaining }` or returns `{ ok: false, retryAfter }`, the seconds until enough tokens are there. A cost larger than the bucket, or a rate or size that is not positive, throws a `RangeError`. `settle(now, estimated, actual)` refills to `now`, then gives back `estimated - actual` (capped at the size) or charges the overrun, which can leave the bucket below zero; it returns the new level.
2. **`route`**: order the models that can serve a request. Keep models whose context window holds the input tokens plus `maxOutput`, that have every requested feature, and that are in `allowed` when given; if none are left, throw a `RangeError`. With `prefer: "price"`, sort by estimated cost (input tokens times input price plus `maxOutput` times output price), then latency; with `prefer: "latency"`, the other way round; then by the order given. Models whose provider's circuit is open (`openUntil` later than `now`) go after all the others, in the same order among themselves.

```bash
npx vitest run --config vitest.challenges.config.ts 111-the-model-gateway
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/111-the-model-gateway).

## Go further

- [Chapter 47](../../part-13/47-api-styles-and-bff/) (API styles and the BFF): the gateway as a backend for frontend
- [Chapter 53](../../part-14/53-client-resilience-patterns/) (client resilience patterns): retries, backoff and circuit breakers for any call
- [Chapter 87](../../part-20/87-streaming-llm-output/) (streaming LLM output): what the browser does with the stream the gateway sends
- [Chapter 94](../../part-20/94-agent-observability-and-cost/) (agent observability and cost): what to measure per request, tenant and feature
