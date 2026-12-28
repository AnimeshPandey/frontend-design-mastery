# 179 · A Lease That Fences

> Level: L6 · Part 29 · Builds on: 162, 172

## The problem

**Design round.** Several workers can pick up the same job: add today's sales to a running total, or append to a payout file. Only one may do it at a time. Design that.

Questions worth asking first: what breaks if two do it at once, wasted money or wrong data? Can the thing being written refuse a write? How long can a worker stop without knowing it, through garbage collection, a suspended container or a slow disk?

The usual first answer is a lock with an expiry. The expiry is needed, because a worker that dies would hold the lock for ever. It also means a worker that only slept can wake after its lock has passed to someone else, and it has no way to feel that time went by.

## How it works

![Diagram: take a lease that carries a rising number, then send that number with the read and every write, then let the store refuse a number it has moved past](diagram.svg)

A lock that expires is a lease. The lock service can hand out a number with each lease, higher every time, called a fencing token. The worker sends it along with its requests, and the store refuses anything lower than the highest it has seen.

Two details decide whether this works:

- **The store does the comparing.** A check inside the worker happens before the write, and the worker can stop in between.
- **The store must have seen the newer number.** If the new holder has only read, and the store did not record the token on that read, the old holder's write still looks current.

There is often a simpler route. If the whole job is to read one record and write it back, store a version with it and write only when the version is unchanged. That is compare and set. It gives the right result without any lock, and the lock is then only there to save repeated work.

## The code

[`lease-that-fences.ts`](lease-that-fences.ts) has a lease service, a store that can guard itself in three ways or not at all, and three schedules where worker A stops at a bad moment.

## Run it

```bash
npx tsx chapters/part-29/179-lease-that-fences/demo.ts
npx vitest run chapters/part-29/179-lease-that-fences
```

<!-- demo-output:start -->
```text
A adds 100, B adds 200, A sleeps past its lease. Right total: 300
guard            before check  after check  after, B mid job
---------------  ------------  -----------  ----------------
lock only        100 lost      100 lost     200 lost        
check first      300           100 lost     200 lost        
fence writes     300           300          200 lost        
fence reads      300           300          300             
compare and set  300           300          300             

RESULT: checking that you still hold the lock helps only if you sleep before the check
        fencing works once the store has seen the newer token, so fence the read too
        compare and set needs no lease to be correct here; the lease only saves repeated work
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Expiring lock only | Simple, and a dead worker frees it | A paused worker can overwrite newer work |
| Long expiry, renewed by heartbeat | Fewer false takeovers | Slow recovery after a crash, and a heartbeat thread can live while the work thread is stuck |
| Fencing token checked by the store | Correct even when a worker is paused | The store has to support it |
| Compare and set on a version | Correct with no lock at all | Only for what one conditional write can cover, and losers redo work |

**Model limits:** time is a counter and the schedules are fixed, so each run is the same. A real lock service can itself fail over and must not hand out a number twice, which is why the number usually comes from a system that agrees by consensus. A store outside your control, such as an email provider, cannot compare tokens. There you need an idempotency key, as in chapter 172.

## How it's done in production

- [Martin Kleppmann: how to do distributed locking](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html) separates locks for efficiency from locks for correctness and describes the fencing token. Checked 2026-12-29.
- [Redis: distributed locks](https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/) says you should implement fencing tokens, especially for processes that can take significant time. Checked 2026-12-29.
- [etcd: why etcd](https://etcd.io/docs/v3.5/learning/why/) discusses using its revision number as the fencing token. Checked 2026-12-29.
- [RFC 9110: If-Match](https://www.rfc-editor.org/rfc/rfc9110#field.if-match) is compare and set over HTTP: the write applies only if the version you read is still current. Checked 2026-12-29.

## Interview angle

1. Why does a distributed lock need an expiry? *Hint:* ask what happens when the holder dies. *Follow-up:* what new problem does the expiry create?
2. The holder checks the lock just before writing. Is it safe now? *Hint:* look at the gap after the check. *Follow-up:* does a shorter gap change the answer?
3. What is a fencing token and who checks it? *Hint:* follow the number to where the write lands. *Follow-up:* what if the store cannot compare numbers?
4. Where does the number come from? *Hint:* it may never repeat or go backwards. *Follow-up:* what happens after the lock service fails over?
5. An old holder writes before the new one has written anything. What happens? *Hint:* ask what the store knows at that moment. *Follow-up:* how would a read close that gap?
6. Could you drop the lock entirely? *Hint:* look at what the job reads and writes. *Follow-up:* what does the lock still save you?
7. The work takes longer than the lease. What do you do? *Hint:* compare renewing with splitting the work. *Follow-up:* what if renewal succeeds but the work is stuck?
8. How would you test this? *Hint:* control time and order in the test. *Follow-up:* what would you watch in production?

## Red flags

- A lock with no expiry.
- An expiry and the belief that the holder always knows when it has passed.
- A token that the worker compares and the store never sees.
- Using a lock for correctness without asking whether the store can refuse a write.
- Raising the expiry until the bug stops appearing.

## Challenges

1. **`admit`**: takes a list of `{ key, token }` writes. Return for each whether a store with a separate floor for every key accepts it. A token equal to the floor is accepted, and the first write to a key always is.
2. **`replayLeases`**: takes a log of `{ op, owner, at }` for one lock and a lease length. `acquire` returns the new token or `null` while another lease is live. `renew` and `release` return `true` only for the live holder, and a renewal makes the lease end at `at` plus the length. Tokens count 1, 2, 3. A lease is over at the moment it ends.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/179-lease-that-fences).

## Go further

Chapter 162 uses a lease and a position check to keep a durable run from being driven twice. The Casebook's guide on [locks and fencing](https://frontendcasebook.com/guides/backend/locks-and-fencing/) covers choosing a lock service.
