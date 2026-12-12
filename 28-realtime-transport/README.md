# 28 · Realtime Transport

> Level: L4 · Part 6 · Builds on: 08

> SSE/WS reconnect backoff+jitter; Last-Event-ID.

## The problem

Live dashboards, chat and notifications need the server to push updates. Connections drop on flaky networks, and a client that reconnects instantly on every drop creates a reconnect storm that hammers the server. Events can be lost during a drop or delivered twice after one, so the client must reconnect politely, catch up from where it stopped and apply each event once.

## How it works

![Diagram](../assets/28-realtime-transport.svg)

`createSseClient` and `createWsClient` model a transport with `connect`, `drop`, `push` and `applied`. After a drop the client schedules a reconnect with exponential backoff from `baseMs` up to `maxMs`; with `jitter` the delay is random inside that window so many clients do not retry in lockstep, and `naive` reconnects immediately. Every event has an id, `lastEventId` tracks the newest one, and `replayFrom` returns buffered events after it so gaps are filled without double-applying. `activeSockets` must never exceed 1. In the demo, 20 drops cost a naive client 20 opens and a backoff client 4, and an SSE replay from event 10 delivers the 2 missed events.

## The code

- [`createSseClient`](realtime-transport.ts), [`createWsClient`](realtime-transport.ts)

## Run it

```bash
npx tsx 28-realtime-transport/demo.ts
npx vitest run 28-realtime-transport
```

<!-- demo-output:start -->
```text
SIMULATION: 30% drop-like storm — naive vs backoff+jitter; SSE replay
[1/3] Reconnect after 20 drops
client             attempts  totalOpens  activeSockets
-----------------  --------  ----------  -------------
WS naive           20        20          1            
WS backoff+jitter  3         4           1            
SSE after replay   1         2           1            
[2/3] Last-Event-ID gap fill
  replayed from 10 → 2 events; applied total 12
[3/3] What the numbers mean
  Naive stacks reconnects into an open storm; backoff coalesces; SSE replays gaps.

RESULT: naive opens 20; backoff opens 4; SSE replay 2.
        At-most-one active socket; Last-Event-ID fills gaps after drops.
```
<!-- demo-output:end -->

## Trade-offs

WebSocket is bidirectional and low-overhead for chat and collaboration, but needs its own reconnect, heartbeat and auth handling. Server-sent events are simpler, run over plain HTTP, reconnect automatically and carry Last-Event-ID, but push in one direction only. Long polling works through any proxy at the cost of more requests. Choose by direction, proxy constraints and how much reconnect logic you want to own.

**Model limits:** connect, drop and replay with backoff on a fake clock; it omits proxies that buffer server-sent events, head-of-line blocking, server fan-out and ordering across several tabs.

## How it's done in production

- MDN [WebSockets API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API): the browser API and its lack of automatic reconnect
- MDN [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events): `EventSource`, event ids and automatic retry
- WHATWG [Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html): the `Last-Event-ID` reconnection rules
- IETF [RFC 6455](https://www.rfc-editor.org/rfc/rfc6455): the WebSocket protocol, including ping and pong frames
- AWS Builders' Library [Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/): why jitter matters

## Interview angle

1. How do you choose between WebSocket, SSE and long polling? *Hint:* Pick WebSocket for bidirectional low-latency traffic like chat, SSE for one-way feeds such as notifications, and long polling when proxies block both. *Follow-up:* What changes behind a corporate proxy?
2. Why does reconnect need backoff with jitter? *Hint:* Without them every client retries together, so a brief outage becomes a synchronized storm; the demo shows 20 opens versus 4. *Follow-up:* What is a sensible cap on the backoff?
3. How do you get exactly-once UI effects over at-least-once messages? *Hint:* Give every event an id, remember the last applied id and ignore duplicates, so replays and retries are harmless. *Follow-up:* Where do you persist the last applied id?
4. How would you sketch a presence system? *Hint:* Clients send heartbeats with a TTL, the server keeps the last-seen time per user, and the UI shows a user as away after the TTL. *Follow-up:* How do you handle a tab closed without a goodbye?
5. What happens when authentication expires in the middle of a socket? *Hint:* Refresh the token before it expires and re-authenticate the connection, because a socket outlives the credential it was opened with. *Follow-up:* Do you reconnect or refresh in place?
6. What do you do about backpressure when the UI cannot keep up? *Hint:* Buffer with a cap, coalesce or drop the oldest updates, and ask the server to slow down if the protocol allows it. *Follow-up:* Which updates are safe to drop?
7. How does SSE replay with Last-Event-ID work? *Hint:* The browser sends the last event id on reconnect and the server replays everything after it, which the demo does for 2 events. *Follow-up:* What if the server's buffer no longer holds that id?
8. How do you queue outbound messages while offline and sync later? *Hint:* Persist messages in an outbox with idempotency keys and replay them in order on reconnect, marking each as sent or failed. *Follow-up:* How do you show failed messages to the user?

## Red flags

- Reconnecting in a tight loop with no backoff or jitter
- Assuming each WebSocket message is delivered exactly once and in order
- No heartbeat, so a half-open connection looks healthy
- Applying events without ids or dedupe, so replays double-apply
- No outbound queue, so messages typed while offline are lost

## Challenges

1. **`createWsClientWithHeartbeat`**: send pings every `pingMs` and drop the connection when none is answered within `timeoutMs`.
2. **`createAuthedWs`**: `refreshToken(token)` swaps the credential while `isConnected()` stays true.

```bash
npx vitest run --config vitest.challenges.config.ts 28-realtime-transport
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/28-realtime-transport).

## Go further

- [Chapter 01](../01-debounce-throttle/) (debounce and throttle): the same coalescing idea on the input side
- [Chapter 10](../10-optimistic-ui/) (optimistic UI): reconciling local state with server acknowledgements
- [Chapter 23](../23-tokens-and-storage/) (tokens and storage): expiring auth on a long-lived socket
- [Chapter 33](../33-offline-sync-conflicts/) (offline sync and conflicts): an outbox for messages sent while disconnected
