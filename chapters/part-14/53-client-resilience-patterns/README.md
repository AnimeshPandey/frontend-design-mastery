# 53 · Client Resilience Patterns

> Level: L5 · Part 14 · Builds on: 07, 08, 28

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/53-client-resilience-patterns/). Bug cases on this topic: [Degraded Mode When the Model Is Down](https://frontendcasebook.com/fallback-model-degraded/), [Rate Limit UX: Cooldowns Beat Error Toasts](https://frontendcasebook.com/rate-limit-ui-cooldown/), [Promise Chains That Swallow Errors](https://frontendcasebook.com/promise-chain-errors/), [Idempotent Retries on POST](https://frontendcasebook.com/idempotency-retry/).
<!-- casebook:end -->

## The problem

When a dependency starts failing, the client's reaction decides whether the incident stays small. Retrying every failed call three times feels safe, but during the demo's 60-second incident, where the dependency fails 90% of calls, it sends 3.43 calls for every request to a service that is already struggling, which is how a partial outage becomes a full one. A retry budget that allows retries for about 10% of requests holds the load at 1.10×, and adding a circuit breaker, which stops calling after repeated failures, drops it to 0.09× and lets the service recover. The same idea applies to rendering: one error boundary around the whole page blanks 21.9% of page loads when each of 12 widgets throws on 2% of renders, while a boundary around each widget region loses only the 2.0% of widgets that actually failed.

## How it works

![Diagram: retry budget, then circuit breaker, then region error boundaries](diagram.svg)

`simulate(rng, policy, scenario)` sends 50 requests a second for three minutes. Each call fails with the scenario's base rate, or with the incident rate between 60 and 120 seconds. A `Policy` sets `maxRetries`, an optional `budgetRatio` and an optional `breaker`. The retry budget is a token bucket: every request adds `budgetRatio` tokens, up to 10, and every retry spends one, so retries can never exceed about 10% of traffic. The breaker counts failures in a sliding window and, once `failures` is reached, opens for `openMs`, during which requests fail immediately without calling the dependency. The result is the number of calls per request during the incident and the success rates.

`renderPages(rng, pages, widgets, failRate)` renders each page's widgets and counts what is lost. With a single boundary at the page level, any failed widget replaces the whole page with a fallback, so every widget slot on that page is lost. With one boundary per region, only the failed widget shows its fallback.

**Failures caused by load.** The third comparison removes the first one's biggest simplification. `overload(rng, policy, scenario)` sends 50 requests a second for two minutes to a dependency that serves 70 calls a second, cut to 20 from 30 s to 40 s. Calls wait in one first-in-first-out queue and the client gives up after 1 s, but the server cannot tell, so it still spends capacity on calls nobody is waiting for. The [Google SRE book](https://sre.google/sre-book/addressing-cascading-failures/) names both halves of that loop: servers spending work on requests that will miss their client's deadline, and retries keeping a backend overloaded. With no retries the queue drained and requests succeeded again 12 s after capacity came back. Three retries per request sent 200 calls a second against a capacity of 70, spent 79.0% of the server's time on dead calls and never recovered in the 80 s that were left; their 25.5% success is almost all from before the slowdown. Backoff with jitter, which waits a random time of up to 1, 2 and 4 s before each retry, changed when the retries arrived but not how many, so its row is the same. The 10% budget recovered, but in 19 s, slower than no retries: its 5 retries a second used a quarter of the 20 calls a second of spare capacity the queue needed to drain. Budget plus breaker recovered in 6 s with 88.4% success, the best of the five, because failing fast while open let the queue empty.

## The code

- [`Policy`, `Scenario`, `POLICIES`](client-resilience-patterns.ts)
- [`simulate`](client-resilience-patterns.ts)
- [`renderPages`](client-resilience-patterns.ts)
- [`overload`, `OVERLOAD_POLICIES`, `SLOWDOWN`](client-resilience-patterns.ts)

## Run it

```bash
npx tsx chapters/part-14/53-client-resilience-patterns/demo.ts
npx vitest run 53-client-resilience-patterns
```

<!-- demo-output:start -->
```text
MODEL: 50 requests/s for 3 minutes; the dependency fails 90% of calls from 60 s to 120 s, 1% otherwise
[1/3] Calls to the failing dependency during the incident
policy                       calls per request  success in incident  success overall
---------------------------  -----------------  -------------------  ---------------
no retries                   1.00×              10.1%                69.5%
3 retries each               3.43×              35.7%                78.6%
3 retries, 10% retry budget  1.10×              11.4%                70.5%
budget + circuit breaker     0.09×              0.9%                 65.5%
[2/3] 10,000 page loads, 12 widgets, each widget throws on 2% of renders
error boundary         pages blanked  widget slots lost
---------------------  -------------  -----------------
one around the page    2190           21.9%
one per widget region  0              2.0%
[3/3] Failures caused by load, 2 minutes at 50 requests/s: the dependency serves 70 calls/s, only 20 from 30 s to 40 s; calls queue and time out after 1 s
policy                                      calls/s after 40 s  time to recover after 40 s  success  server time on dead calls
------------------------------------------  ------------------  --------------------------  -------  -------------------------
no retries                                  50.0                12 s                        82.5%    17.5%
3 retries each                              200.0               never                       25.5%    79.0%
3 retries, exponential backoff with jitter  200.0               never                       25.5%    79.0%
3 retries, 10% retry budget                 51.3                19 s                        76.5%    25.4%
budget + circuit breaker                    46.8                6 s                         88.4%    2.9%

RESULT: incident: 3 retries each send 3.43× calls to a failing dependency; budget + breaker send 0.09×.
        error boundaries: a page-level boundary blanks 21.9% of loads; region boundaries lose 2.0% of widgets.
        slowdown: no retries recovers 12 s after capacity returns; 3 retries send 200 calls/s with or without backoff and never recover; a budget 19 s; budget + breaker 6 s.
```
<!-- demo-output:end -->

## Trade-offs

Retries raise success when failures are brief and independent, which is why the naive policy shows the best success rate in this model, but they multiply load exactly when the dependency can least afford it. A budget keeps most of the benefit for rare failures and stops retries from becoming a storm. A circuit breaker gives up successes, 0.9% during the incident here against 11.4% with the budget alone, and can stay open a few seconds after recovery, in exchange for removing nearly all load so the service can come back. Backoff with jitter spreads retries over time instead of reducing them, so it complements a budget rather than replacing it. Finer error boundaries keep more of the page working but each needs a fallback that makes sense on its own, and too many make a page full of small error messages.

When failures come from load, the question changes from how many requests a retry rescues to whether the dependency can drain its queue. Unbounded retries, with or without backoff, turned a 10-second slowdown into an outage that outlived it. A budget prevents that but still spends headroom, so it is cheap only when the service runs well below capacity. The breaker is what made recovery fast, because it removes load while the queue is full of dead calls; the server's half of the fix is to drop a call whose deadline has passed instead of serving it.

**Model limits:** in the first comparison failures are independent of load, so it cannot show retry storms making an outage worse, which is the main reason budgets exist in production; the third comparison adds that loop. Retries are immediate except in the one backoff row, the breaker has no half-open probe (the first challenge adds one), and widgets fail independently. The load comparison keeps sending 50 requests a second whatever happens, where real users give up or reload; it has one unbounded queue that never drops a call, a server that neither checks deadlines nor sheds load, and every client sharing one budget and one breaker. Its capacities, timeout and backoff are assumptions, and "recovered" means at least 90% of a second's requests succeed. The ratios are the point: unbounded retries multiply load, a budget caps it, a breaker removes it, and boundary placement decides how much one failure takes with it.

## How it's done in production

- Marc Brooker (Amazon Builders' Library), [Timeouts, retries and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter): retry budgets and why retries amplify load
- Google SRE book, [Handling overload](https://sre.google/sre-book/handling-overload/) and [Addressing cascading failures](https://sre.google/sre-book/addressing-cascading-failures/): client-side throttling and retry limits
- Martin Fowler, [Circuit breaker](https://martinfowler.com/bliki/CircuitBreaker.html) and Microsoft Azure Architecture Center, [Circuit breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker): closed, open and half-open states
- React, [Catching rendering errors with an error boundary](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary): where boundaries go and what they catch
- Dean and Barroso (Google Research), [The tail at scale](https://research.google/pubs/the-tail-at-scale/): hedged requests for tail latency

## Interview angle

1. A dependency starts failing and your client retries each call three times. What happens? *Hint:* Load on the failing service multiplies, 3.43× in the demo during a 90% failure incident, which can turn a partial outage into a full one. *Follow-up:* Why does backoff alone not fix this?
2. How does a retry budget work? *Hint:* A token bucket filled by a fraction of normal requests and drained by each retry, so retries stay under about 10% of traffic, 1.10× load in the demo. *Follow-up:* Should the budget be per client, per endpoint or global?
3. What does a circuit breaker add on top of a retry budget? *Hint:* It stops calling a dependency that keeps failing and fails fast for a cooldown: 0.09× load in the incident, and after the slowdown it recovered in 6 s against 19 s for the budget alone. *Follow-up:* What should the user see while the breaker is open?
4. Why does a breaker need a half-open state? *Hint:* After the cooldown it lets one probe through instead of all traffic, so a still-broken service is not flooded and a recovered one closes the breaker on success. *Follow-up:* What if the probe hangs?
5. Where do you put error boundaries on a dashboard? *Hint:* Around each independent region, so one widget throwing loses that widget; a single page-level boundary blanks 21.9% of loads in the demo. *Follow-up:* What can an error boundary not catch?
6. What is a hedged request and when is it worth it? *Hint:* After a delay near the p95 latency, send a second copy and keep whichever answers first, cancelling the other; it cuts tail latency for idempotent reads at the cost of extra load. *Follow-up:* Why must hedged requests be cancellable (chapter 08)?
7. Which requests are safe to retry? *Hint:* Idempotent ones: reads, PUT and DELETE, and other writes with an idempotency key; retrying a non-idempotent POST can charge a customer twice. *Follow-up:* How does the client generate the key?
8. Why can a dependency stay down after the cause of a slowdown is gone? *Hint:* Calls queue past the client's timeout and the server still serves them, while retries refill the queue: 3 retries sent 200 calls/s against 70 of capacity and never recovered, with or without backoff; no retries recovered in 12 s. *Follow-up:* What should the server do with a call whose client has already given up?

## Red flags

- Fixed retry counts with no budget, on every call
- Retrying non-idempotent writes without an idempotency key
- Retries at several layers that multiply each other
- One error boundary around the whole application
- Reconnect loops with no jitter, so every client returns in the same second
- Fallbacks that hide failures from monitoring

## Challenges

1. **`createCircuitBreaker`**: closed, open and half-open states on an injected clock: open after `failureThreshold` consecutive failures, reject while open, let exactly one probe through after `openMs`, close on its success and reopen on its failure.
2. **`hedge`**: start an attempt, start a second one if the first has not answered after `hedgeAfterMs`, resolve with the first answer and abort the other attempt's `AbortSignal`.

```bash
npx vitest run --config vitest.challenges.config.ts 53-client-resilience-patterns
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-14/53-client-resilience-patterns).

## Go further

- [Chapter 07](../../part-02/07-request-waterfalls/) (request waterfalls): fewer calls means fewer things to retry
- [Chapter 08](../../part-02/08-abort-races-and-stale/) (abort races and stale responses): cancelling the loser of a hedged request
- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): reconnecting with backoff and jitter
- [Chapter 52](../52-frontend-observability/) (frontend observability): making sure fallbacks are still reported
