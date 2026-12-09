# 33 · Offline Sync & Conflicts

> Outbox queue, idempotent replay, conflict count.

## The problem

Offline writes must replay once and surface version conflicts instead of silently clobbering.

## How it works

![Diagram](../assets/33-offline-sync-conflicts.svg)

Outbox with idempotency keys; replay applies or records conflicts when baseVersion ≠ server.

## The code

- [`createOfflineSync`](offline-sync-conflicts.ts)

## Run it

```bash
npx tsx 33-offline-sync-conflicts/demo.ts
npx vitest run 33-offline-sync-conflicts
```

<!-- demo-output:start -->
```text
SIMULATION: 10 offline writes — replay, conflict, idempotency
[1/3] Replay
pass    applied  conflicts  duplicatesSkipped
------  -------  ---------  -----------------
first   9        1          0                
second  0        0          0                
[2/3] Conflicts
  conflict count total: 1
  outbox remaining: 0
[3/3] What the numbers mean
  Idempotency keys prevent double apply; version mismatch → conflict UI.

RESULT: applied 9; conflicts 1; dup skipped on enqueue/replay.
        Outbox replays offline mutations once; conflicts surface by version.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Optimistic offline vs chapter 10.
2. Sync ordering.
3. Auth expiry while offline.
4. Storage quotas.
5. Idempotency keys.
6. Conflict UI patterns.
7. Background Sync API.
8. Partial replay failures.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. LWW merge strategy.
2. Dependent outbox ordering.

```bash
npx vitest run --config vitest.challenges.config.ts 33-offline-sync-conflicts
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
