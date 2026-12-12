# Interview 13 · Design an analytics and telemetry SDK

> 45-minute frontend system design mock. Level: L5. Chapters: 01, 20, 28, 33, 52.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Who embeds it, event volume, delivery guarantees, privacy, bundle budget |
| Estimate | 5 | Events per session, bytes per event, requests per minute, SDK size |
| API and client model | 5 | Public `track` API, batch endpoint, queue, identity and consent state |
| Component tree | 10 | Capture, enrich, queue, batch, transport, persistence, config |
| Deep dives | 15 | Delivery on page exit, batching, sampling, retries, error grouping |
| Wrap | 5 | Effect on the host page, privacy, data quality metrics |

## Clarifying questions

1. Who installs the SDK? → Our own apps and about 300 customer sites that paste a script tag; we do not control their pages.
2. What does it capture? → Page views, clicks on tagged elements, custom events, web vitals and JavaScript errors.
3. How much traffic? → About 50 million page views a day, peaking at 2,000 page views a second.
4. Must every event arrive? → Purchases and sign-ups must; page views and clicks may be sampled; errors must be kept when they are rare.
5. How fresh must dashboards be? → Within five minutes for product dashboards; error alerts within one minute.
6. What privacy rules apply? → Consent is required before anything but strictly necessary events; no personal data in events; regional data residency for EU users.
7. What is the size budget? → Under 10 KB compressed for the loader, because it ships on every customer page.
8. Does it work offline? → Mobile web sessions drop connection often; events captured offline should arrive later.
9. Which browsers? → Evergreen browsers plus Safari two versions back.

## Client-cost estimate

- **Events:** a typical session produces about 40 events: 5 page views, 25 clicks, 5 vitals and a few custom events.
- **Bytes:** about 300 bytes per event before compression, so a session is about 12 KB; batched and compressed, about 3 KB.
- **Requests:** sending each event alone is 40 requests a session, or 80,000 requests a second at peak; batches of 20 or every 5 seconds cut that to about 4,000.
- **Main thread:** capture must stay under a millisecond per event; serialization and compression happen in idle time.
- **Storage:** an offline queue capped at 500 events or 200 KB, oldest low-priority events dropped first.

## API and client model

- Public API: `analytics.track(name, properties)`, `analytics.page()`, `analytics.identify(userId)`, `analytics.consent(categories)`.
- `POST /v1/batch` takes an array of events with a batch id, so a retried batch is stored once.
- `GET /v1/config/:siteKey` returns sampling rates, allowed event names and the collector region, cached for an hour.
- Client state: an in-memory queue, a persisted outbox for events not yet acknowledged, the session id, the anonymous id, consent categories and the remote config.

## Component tree

```text
Loader (tiny, async, queues calls made before the SDK loads)
  Core
    Capture (page views, tagged clicks, vitals, errors)
    Enrich (session, page, release, device class; strips personal data)
    ConsentGate (drops or holds events by category)
    Sampler (per session, keeps all errors and key events)
    Queue → Batcher (size or time) → Transport (fetch keepalive, sendBeacon)
    Outbox (IndexedDB, replays unacknowledged batches)
  RemoteConfig
```

## Deep dives

- [52 frontend observability](../chapters/part-14/52-frontend-observability/): a plain `fetch` on pagehide loses 88.0% of final batches and `sendBeacon` or `fetch` with `keepalive` loses 0, so the last batch is flushed on `pagehide` and `visibilitychange` with a keepalive transport; fingerprints turn 999 message groups into 3 issues, so errors are grouped by normalized message and function names before alerting.
- [52 frontend observability](../chapters/part-14/52-frontend-observability/): a 10% weighted sample keeps events over 10,000 within 4.2% of the truth but a rare checkout error is off by up to 40.3%, so sampling is per session, purchases and errors are always kept, and every kept event carries its weight.
- [33 offline sync conflicts](../chapters/part-08/33-offline-sync-conflicts/): the outbox applied 9 mutations with the duplicate skipped on replay, so unacknowledged batches are persisted with a batch id and replayed once when the connection returns, and the collector deduplicates on that id.
- [01 debounce and throttle](../chapters/part-01/01-debounce-throttle/): 200 raw events became 21 with a 100 ms throttle, so scroll depth and pointer movement are throttled at capture instead of queued one by one.
- [28 realtime transport](../chapters/part-06/28-realtime-transport/): naive reconnects opened 20 connections where backoff opened 4, so when the collector fails the SDK backs off with jitter and a cap instead of retrying every batch at once from 300 customer sites.
- [20 web vitals](../chapters/part-04/20-web-vitals/): one long task moved INP from 40 to 260 ms and layout shifts added up to a CLS of 0.17, so both are values that grow during a page view; the SDK reports each vital once per view with its final value on page hide, not every time it changes.

## Accessibility and security

The SDK must never change the host page's focus, layout or keyboard behaviour, and it must not inject visible elements. Load it with `async`, wrap every handler so an SDK error cannot break the page, and respect the host's Content Security Policy by sending only to the configured collector domain. Strip query strings and form values from captured URLs and elements, never capture input contents, and honour consent before writing any identifier to storage.

## Wrap

The SDK is a queue with a careful transport: capture cheaply, batch, persist what is not acknowledged, and flush on page hide with a keepalive transport. Sampling is per session with weights, and rare events are never sampled away. Watch delivery rate (events received against page views counted server-side), duplicate rate, SDK errors per thousand page views, its main-thread time and the queue drop rate.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Batches by size or time, flushes on `pagehide` with `sendBeacon` or `fetch` keepalive, and persists unacknowledged batches with an id.
- **Senior:** Throttles high-frequency capture, keeps the loader tiny and async, and isolates SDK errors from the host page.
- **Senior:** Gates events on consent and strips personal data before anything leaves the browser.
- **Staff:** Defines the event schema as a versioned contract with validation at the collector, so a bad release of one app cannot pollute shared data.
- **Staff:** Chooses per-session sampling with weights and an always-keep list, and measures delivery rate against a server-side count.
- **Staff:** Designs remote config so sampling and kill switches change without a customer redeploy.
- **Principal:** Decides what the company collects at all, weighing product value against privacy risk, regulatory exposure and storage cost.
- **Principal:** Sets the policy for customer-embedded code: size budget, performance budget and how a bad SDK release is rolled back on 300 sites.
- **Principal:** Weighs building the pipeline against a vendor by data ownership, residency requirements and long-term cost per event.

## Red flags

- One request per event
- Sending the last batch with a plain `fetch` in `unload`
- Uniform per-event sampling that drops rare errors
- Retrying failed batches immediately and forever
- Capturing input values, full URLs with query strings, or personal data
- An SDK error that can break the host page

## Follow-ups

1. How do you measure how many events you are losing?
2. How do you change the event schema without breaking dashboards?
3. What happens when the collector is down for an hour?
4. How would you let a customer delete one user's data?
5. How do you stop a bot from flooding the collector through the SDK?
6. How would you ship a new SDK version to 300 sites safely?
