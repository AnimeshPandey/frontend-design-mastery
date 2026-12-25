# 28 · Realtime Transport

> Level: L4 · Part 6 · Builds on: 08

> SSE/WS reconnect backoff+jitter; Last-Event-ID.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/28-realtime-transport/). Bug cases on this topic: [WebSocket Dashboards and Backpressure](https://frontendcasebook.com/real-time-dashboard-backpressure/), [SSE vs WebSocket for Live UI](https://frontendcasebook.com/sse-vs-websocket/), [WebSocket Reconnect with Backoff](https://frontendcasebook.com/websocket-reconnect/), [Fake Progress Bars and Trust](https://frontendcasebook.com/fake-loading-progress/).
<!-- casebook:end -->

## The problem

Live dashboards, chat and notifications need the server to push updates. Connections drop on flaky networks, and a client that reconnects instantly on every drop creates a reconnect storm that hammers the server. Events can be lost during a drop or delivered twice after one, so the client must reconnect politely, catch up from where it stopped and apply each event once.

## How it works

![Diagram: WS/SSE, then backoff, then replay](diagram.svg)

`createSseClient` and `createWsClient` model a transport with `connect`, `drop`, `push` and `applied`. After a drop the client schedules a reconnect with exponential backoff from `baseMs` up to `maxMs`; with `jitter` the delay is random between 0 and the current backoff so many clients do not retry in lockstep, and `naive` reconnects immediately. Every event has an id, `lastEventId` tracks the newest one, and `replayFrom` returns buffered events after it so gaps are filled without double-applying. `activeSockets` must never exceed 1. In the demo, 20 drops cost a naive client 21 opens (its first connect plus one per drop) and a backoff client 4, and an SSE replay from event 10 delivers the 2 missed events.

The third comparison prices a notification feed. `feeds` gives 1,000 users an hour each with about one notification every 2 minutes (29.9 on average), and `deliver` runs five transports over a 100 ms round trip, counting 700 bytes of headers per HTTP request and 200 bytes per notification. Polling every 5 s made 720 requests and moved 498 KB per user-hour, and a notification still waited 2566 ms on average; polling every 30 s cut that to 120 requests and 87.9 KB but made people wait 15084 ms. Long polling delivered in 50 ms with 136 requests and 98.6 KB, a request per notification plus one per 30 s timeout. Server-sent events and WebSocket also delivered in 50 ms over one connection, at 11.8 KB and 7.6 KB; the notifications themselves are half of SSE's bytes and three quarters of WebSocket's, and keep-alives most of the rest. The cost moves to the server: every online user now holds a connection open.

## The code

- [`createSseClient`](realtime-transport.ts), [`createWsClient`](realtime-transport.ts)

## Run it

```bash
npx tsx chapters/part-06/28-realtime-transport/demo.ts
npx vitest run 28-realtime-transport
```

<!-- demo-output:start -->
```text
SIMULATION: reconnect storm — naive vs backoff+jitter; SSE replay
[1/3] Reconnect after 20 drops
client             attempts  totalOpens  activeSockets
-----------------  --------  ----------  -------------
WS naive           20        21          1
WS backoff+jitter  3         4           1
SSE after replay   1         2           1
[2/3] Last-Event-ID gap fill
  replayed from 10 → 2 events; applied total 12
[3/3] A notification feed, one hour per user, 1,000 users: five transports
transport                            requests per user-hour  KB per user-hour  mean delay ms
-----------------------------------  ----------------------  ----------------  -------------
poll every 5 s                       720                     498               2566
poll every 30 s                      120                     87.9              15084
long polling, 30 s hold              136                     98.6              50
server-sent events, 15 s keep-alive  1                       11.8              50
WebSocket, 30 s ping                 1                       7.6               50

RESULT: naive opens 21; backoff opens 4; SSE replay 2.
        At-most-one active socket; Last-Event-ID fills gaps after drops.
        per user-hour: polling every 5 s 720 requests and 498 KB for 2566 ms of delay; every 30 s 15084 ms; long polling 136 requests at 50 ms; SSE 11.8 KB and WebSocket 7.6 KB over one connection.
```
<!-- demo-output:end -->

## Trade-offs

WebSocket is bidirectional and low-overhead for chat and collaboration, but needs its own reconnect, heartbeat and auth handling. Server-sent events are simpler, run over plain HTTP, reconnect automatically and carry Last-Event-ID, but push in one direction only. Long polling works through almost any proxy at the cost of more requests. Choose by direction, proxy constraints and how much reconnect logic you want to own.

Polling pays for latency in requests: halving the delay doubles the traffic, and almost all of it is headers. Push transports deliver at the speed of one trip, but the server must hold one open connection per online user, which changes how you size, load-balance and deploy it.

**Model limits:** connect, drop and replay with backoff on a fake clock; it omits proxies that buffer server-sent events, head-of-line blocking, server fan-out and ordering across several tabs. The transport comparison uses one round trip time for everyone, counts HTTP headers as a flat 700 bytes and ignores reconnects, compression and HTTP/2 header compression.

## How it's done in production

- MDN [WebSockets API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API): the browser API for a two-way session, and its lack of backpressure
- MDN [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events): `EventSource`, event ids and automatic retry
- WHATWG [Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html): the `Last-Event-ID` reconnection rules
- IETF [RFC 6455](https://www.rfc-editor.org/rfc/rfc6455.html): the WebSocket protocol, including ping and pong frames
- Amazon Builders' Library [Timeouts, retries and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter): why jitter matters

## Interview angle

1. How do you choose between WebSocket, SSE and long polling? *Hint:* WebSocket for two-way traffic such as chat, SSE for one-way feeds, long polling where proxies block both; all three delivered in 50 ms here. *Follow-up:* What changes behind a corporate proxy?
2. Why not poll the server for new notifications? *Hint:* Polling every 5 s cost 720 requests and 498 KB per user-hour and still delayed notifications 2566 ms; every 30 s cut traffic to 87.9 KB and raised the delay to 15084 ms. *Follow-up:* When is polling the right answer anyway?
3. What does a push transport cost the server? *Hint:* SSE moved 11.8 KB per user-hour and WebSocket 7.6 KB, but each online user holds a connection open. *Follow-up:* How does that change load balancing and deploys?
4. Why does reconnect need backoff with jitter? *Hint:* Without them every client retries at once and a short outage becomes a storm: 21 opens for the naive client against 4. *Follow-up:* What is a sensible cap on the backoff?
5. How does SSE replay with Last-Event-ID work? *Hint:* The browser sends the last id on reconnect and the server replays what came after: the demo replayed 2 missed events from event 10. *Follow-up:* What if the server no longer holds that id?
6. How do you get exactly-once UI effects over at-least-once delivery? *Hint:* Give every event an id, remember which ids were applied (the last one is enough when ids only grow) and ignore duplicates, so replays are harmless. *Follow-up:* Where do you persist the last applied id?
7. How do you detect a connection that died silently, and how does presence build on it? *Hint:* Heartbeats with a timeout (challenge 1); presence marks a user away once their heartbeats stop for a TTL, and the 30 s ping also keeps proxies from closing idle connections. *Follow-up:* How do you handle a tab closed without a goodbye?
8. What happens when authentication expires in the middle of a socket? *Hint:* The socket outlives the token it opened with, so refresh before expiry and re-authenticate the connection (challenge 2). *Follow-up:* Do you reconnect or refresh in place?

## Red flags

- Reconnecting in a tight loop with no backoff or jitter
- Assuming each WebSocket message is delivered exactly once and in order across reconnects
- No heartbeat, so a half-open connection looks healthy
- Applying events without ids or dedupe, so replays double-apply
- No outbound queue, so messages typed while offline are lost

## Challenges

1. **`createWsClientWithHeartbeat`**: send pings every `pingMs` and drop the connection when none is answered within `timeoutMs`.
2. **`createAuthedWs`**: `refreshToken(token)` swaps the credential while `isConnected()` stays true.

```bash
npx vitest run --config vitest.challenges.config.ts 28-realtime-transport
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-06/28-realtime-transport).

## Go further

- [Chapter 01](../../part-01/01-debounce-throttle/) (debounce and throttle): the same coalescing idea on the input side
- [Chapter 10](../../part-02/10-optimistic-ui/) (optimistic UI): reconciling local state with server acknowledgements
- [Chapter 23](../../part-05/23-tokens-and-storage/) (tokens and storage): short-lived access tokens and refresh, the auth a long-lived socket outlives
- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync and conflicts): an outbox for messages sent while disconnected
