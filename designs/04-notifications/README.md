# Design 04 · Notifications

> Composes chapters (01 debounce coalesce, 08 abort, 10 optimistic, 21 live region) into one interview-shaped product surface.

## The problem

You need a small runnable system that cites chapter demos by number. It is plain TypeScript, with no framework.

## How it is composed

01 debounce coalesce, 08 abort, 10 optimistic, 21 live region.

Pairs with [interview 04](../../interviews/04-notifications.md).

## Run it

```bash
npx tsx designs/04-notifications/demo.ts
npx vitest run designs/04-notifications
```

<!-- demo-output:start -->
```text
SIMULATION: Design 04 notifications (01+08+10+21)
[A] burst coalesced visible=5 uiUpdates=1
[B] mark-read optimistic=true after fail=false
[C] rapid toggles aborted=7
[D] live region announcements=4

RESULT: coalesced visible=5 uiUpdates=4; rollback read=false; aborted=7; announcements=4.
```
<!-- demo-output:end -->

## Trade-offs

Headless deterministic models beat pixel UI for interview prep. Interactive HTML is optional sugar and is not required to prove the RESULT.

## Challenges

None on `main`. Implement product variants in your own branch after the paired mock.
