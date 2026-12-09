# 28 · Realtime Transport

> SSE/WS reconnect backoff+jitter; Last-Event-ID.

## The problem

Flaky networks cause reconnect storms; events need idempotent apply and gap fill.

## How it works

![Diagram](../assets/28-realtime-transport.svg)

SseClient/WsClient models: naive stacked opens vs backoff+jitter; SSE replay from Last-Event-ID.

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

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Choose WS vs SSE vs long-poll.
2. Backoff + jitter why?
3. Exactly-once UI over at-least-once.
4. Presence sketch.
5. Auth expiry mid-socket.
6. Backpressure.
7. SSE Last-Event-ID.
8. Offline outbound queue.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Heartbeat/ping timeout.
2. Auth token refresh mid-connection.

```bash
npx vitest run --config vitest.challenges.config.ts 28-realtime-transport
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
