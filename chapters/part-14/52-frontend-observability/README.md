# 52 · Frontend Observability

> Level: L5 · Part 14 · Builds on: 20, 28, 33

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/52-frontend-observability/). Bug cases on this topic: [RUM Dashboards Devs Actually Open During Incidents](https://frontendcasebook.com/observability-rum-dashboard/), [Source Maps in Production (Safely)](https://frontendcasebook.com/source-maps-production/).
<!-- casebook:end -->

## The problem

Telemetry from browsers is noisy, lossy and expensive, and each of those breaks a different decision. Error messages carry ids, URLs and values, and minified stack frames carry line and column numbers that change every build, so grouping by message turns 1,000 errors from 3 bugs into 999 "issues" and nobody can tell which bug is biggest. The last events of a visit are sent as the page is hidden, and a plain `fetch` started then is cancelled when the page is torn down: in the demo it loses 88.0% of final batches, while `sendBeacon` or `fetch` with `keepalive` loses 0. Keeping every event is costly, so events are sampled; weighting each kept event by the inverse of the rate recovers frequent counts within 4.2% over 20 seeds, but a rare event such as a checkout error is off by up to 40.3%.

## How it works

![Diagram: fingerprint errors, then beacon on pagehide, then weighted sampling](diagram.svg)

`errorStream(rng, count)` produces errors from three causes, each with a message that embeds varying ids, URLs, quoted values or hex numbers, and a stack whose frames name the same functions with a random file, line and column on each event, as if from different builds. `normalizeMessage` replaces URLs, hex values, quoted strings and numbers with placeholders, and `fingerprint` joins the normalized message with the function names of the stack, dropping locations. `groupBy` counts events per key, so the demo compares raw message, top frame with location, and fingerprint.

`deliverOnPagehide(rng, sessions, transport)` models the last batch of a visit: the request needs 20 to 300 ms and the browser tears the page down 0 to 100 ms after it is hidden. A plain `fetch` is lost if it has not finished by then; a `keepalive` transport, which is what `sendBeacon` uses, is handed to the browser and outlives the page. `weightedSample(rng, events, rate)` keeps each event with probability `rate` and counts it with weight `1 / rate`, and `pageEvents` generates a stream where page views are common and checkout errors rare.

## The code

- [`errorStream`, `normalizeMessage`, `fingerprint`, `groupBy`](frontend-observability.ts)
- [`deliverOnPagehide`](frontend-observability.ts)
- [`pageEvents`, `weightedSample`](frontend-observability.ts)

## Run it

```bash
npx tsx chapters/part-14/52-frontend-observability/demo.ts
npx vitest run 52-frontend-observability
```

<!-- demo-output:start -->
```text
MODEL: 1,000 errors from 3 bugs, 10,000 page exits, 100,000 analytics events
[1/3] Grouping errors into issues
group by                                          issues
------------------------------------------------  ------
raw message                                       999
top stack frame with line and column              999
fingerprint: normalized message + function names  3
[2/3] Sending the last batch when the page is hidden
transport                     lost  of sessions
----------------------------  ----  -----------
fetch()                       8801  88.0%
sendBeacon / fetch keepalive  0     0.0%
[3/3] Keep 10% of events, weight each kept event by 10, over 20 seeds
event           true count  worst error %
--------------  ----------  -------------
page_view       69833       2.1
click           27124       4.2
checkout_error  201         40.3
add_to_cart     2842        10.5

RESULT: 1000 errors from 3 causes: 999 groups by message, 3 by fingerprint. pagehide: fetch loses 88.0%, beacon 0.
        10% weighted sample over 20 seeds: events over 10,000 within 4.2%; the rare checkout_error off by up to 40.3%.
```
<!-- demo-output:end -->

## Trade-offs

Fingerprinting trades over-splitting for over-merging: strip too little and one bug becomes thousands of issues, strip too much and two bugs with similar messages share one issue and the smaller is hidden. Source maps make stacks readable but are best uploaded to the error service for every build and kept off the public site, since they can embed the original source. Beacons survive page exit but are fire-and-forget: there is no response, a 64 KiB cap on keepalive data in flight per page, and no retry, so they suit the final small batch, not everything. Sampling cuts cost linearly but its error grows as counts shrink, which is exactly where errors live; sampling per session or trace rather than per event keeps related events together, and tail-based sampling decides after the session ends so every session with an error can be kept.

**Model limits:** latency and teardown times are invented ranges, so 88.0% is a property of those ranges rather than a browser measurement; the point is that any request racing teardown can lose. Errors have exactly three causes with clean templates, and sampling draws are independent. Real grouping uses more signals, such as the error type and which stack frames are the app's own code, and real pipelines drop events for other reasons, such as ad blockers.

## How it's done in production

- MDN [`Navigator.sendBeacon()`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon) and [`RequestInit` keepalive](https://developer.mozilla.org/en-US/docs/Web/API/RequestInit): requests that outlive the page
- MDN [`pagehide` event](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event) and Chrome for Developers, [Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api): the hidden state (`visibilitychange`) is the last reliable moment to send data, `pagehide` the next best
- Sentry, [Issue grouping](https://docs.sentry.io/concepts/data-management/event-grouping/): fingerprints from stack traces and messages
- OpenTelemetry, [Sampling](https://opentelemetry.io/docs/concepts/sampling/): head and tail sampling and what each can keep
- web.dev, [Back/forward cache](https://web.dev/articles/bfcache): why `unload` is unreliable and `pagehide` is preferred

## Interview angle

1. Your error dashboard shows 5,000 issues but users report three bugs. What is wrong? *Hint:* Grouping by raw message splits each bug by its ids, URLs and build-specific line numbers; a fingerprint of the normalized message and function names takes the demo's 999 groups to 3. *Follow-up:* What goes wrong if the fingerprint strips too much?
2. Why do analytics lose the last events of a visit? *Hint:* A plain `fetch` started on pagehide is cancelled when the page is torn down, 88.0% of the time in the demo; `sendBeacon` or `fetch` with `keepalive` hands the request to the browser and loses 0. *Follow-up:* What are the limits of `sendBeacon`?
3. Which event should trigger the final flush: `unload`, `beforeunload` or `pagehide`? *Hint:* `visibilitychange` to hidden, with `pagehide` next best: `unload` no longer fires by default in Chrome, is unreliable on mobile and keeps pages out of Firefox's back/forward cache. *Follow-up:* What happens if the page is restored from the back/forward cache?
4. How does sampling at 10% still give correct totals? *Hint:* Weight each kept event by 10; frequent events come back within a few percent, 4.2% in the demo, but rare events swing by tens of percent. *Follow-up:* How do you estimate the error bars on a sampled count?
5. How do you sample without losing the errors you care about? *Hint:* Decide per session after it ends (tail-based sampling), keeping every session with an error at weight 1 and sampling the rest with weights. *Follow-up:* What does tail-based sampling cost on the client?
6. How do you make minified stack traces useful? *Hint:* Upload source maps for each build to the error service, privately, and let it match each minified file to its map (Sentry uses a debug id, older setups the release) so frames map back to source. *Follow-up:* What breaks when a deploy forgets to upload them (chapter 49)?
7. How do you stop telemetry from hurting the page it measures? *Hint:* Batch events, send them in idle time or on hide, cap queue size and back off when the collector rejects, so telemetry never competes with user work (chapter 20). *Follow-up:* What should happen when the queue is full?
8. Which fields belong on every client event? *Hint:* Release, session id, page or route, device class and a timestamp, without personal data, so events can be grouped, joined and filtered. *Follow-up:* How do you keep personal data out of error messages?

## Red flags

- Grouping errors by raw message or by minified line and column
- Sending the last batch with a plain `fetch` in `unload`
- Uniform per-event sampling that drops most errors
- Telemetry that retries without limit and floods the collector after an outage
- Personal data in error messages, URLs or breadcrumbs
- Events without a release tag, so a regression cannot be tied to a deploy

## Challenges

1. **`tailSample`**: after each trace ends, keep every trace that contains an error with weight 1 and keep the rest at `rate` with weight `1 / rate`, so totals stay unbiased.
2. **`createBatchSender`**: queue events and send a batch when it reaches `maxBatch` or after `flushMs`; on failure, retry the same batch with exponential backoff from `baseBackoffMs`, keeping order.

```bash
npx vitest run --config vitest.challenges.config.ts 52-frontend-observability
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-14/52-frontend-observability).

## Go further

- [Chapter 20](../../part-04/20-web-vitals/) (web vitals): the field metrics this pipeline carries
- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): another channel that must survive connection loss
- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync conflicts): the same outbox idea for user writes
- [Chapter 56](../56-slos-and-error-budgets/) (SLOs and error budgets): turning these events into service levels
