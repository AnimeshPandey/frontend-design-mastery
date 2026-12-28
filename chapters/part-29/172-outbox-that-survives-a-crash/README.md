# 172 · Outbox That Survives A Crash

> Level: L5 · Part 29 · Builds on: 165, 169

## The problem

A service saves an order in its database and tells other services through a message broker. These are two systems, and no single commit covers both. A process can die between the two steps.

The demo takes one order and one crash. Publishing first leaves an event for an order that does not exist. Saving first leaves an order that nobody hears about.

## How it works

![Diagram: commit order and event together, then relay publishes what is unsent, then consumer ignores repeats](diagram.svg)

`saveWithOutbox` writes the order and a row describing the event in one transaction, so both exist or neither does. `relay` reads rows that are not marked, oldest first, publishes each and then marks it.

The relay can die after publishing and before marking. On restart it publishes that row again, so delivery is at least once. `createConsumer` remembers ids and applies each event one time. In the demo the event is sent 2 times and applied 1 time.

## The code

- [`saveWithOutbox`, `relay` and the two designs without an outbox](outbox-that-survives-a-crash.ts)

The store stands for one database: a function either writes all it was given or nothing. In a real consumer the list of handled ids must be written in the same transaction as the effect, or a crash between them repeats or loses it. Give the id a unique key, so that a second copy handled at the same moment fails to insert.

## Run it

```bash
npx tsx chapters/part-29/172-outbox-that-survives-a-crash/demo.ts
npx vitest run chapters/part-29/172-outbox-that-survives-a-crash
```

<!-- demo-output:start -->
```text
one order, one crash, then a restart
what happens                 orders saved  events sent  events applied  outcome              
---------------------------  ------------  -----------  --------------  ---------------------
publish, die, then save      0             1            1               EVENT WITH NO ORDER  
save, die, then publish      1             0            0               ORDER NOBODY HEARD OF
outbox, die before commit    0             0            0               they agree           
outbox, relay dies unmarked  1             2            1               they agree           

RESULT: Writing to two systems left them disagreeing in 2 of the 4 stories, both of the ones without an outbox.
        With the outbox, the crash after publishing sent the event 2 times and it was applied 1 time.
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Publish directly | No extra table or process | The two can disagree after a crash |
| Outbox with a polling relay | Simple, any database | Delay, load from polling, a table to clean |
| Outbox read from the database log | Low delay, no polling query | A change data capture tool to run |
| One database for both | One commit | Services stop being independent |

**Model limits:** the database, the broker and the crash are a few lines of code. Only one relay runs. With several, rows must be claimed, for example with `FOR UPDATE SKIP LOCKED`, and order between them needs care. Hold that transaction until the row is marked, or use a lease, since the lock ends with the transaction. Rows can also commit in a different order from their numbers, so order holds for one record only if its writers lock that record before numbering the event.

## How it's done in production

- [AWS: transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) describes the dual write problem, warns that messages can be duplicated and should be handled by an idempotent consumer, and says to send them in the order of the database changes. Checked 2026-12-28.
- [Debezium: outbox event router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html) reads an outbox table through change data capture and passes an id that consumers can use to drop duplicates. Checked 2026-12-28.
- [PostgreSQL: the locking clause](https://www.postgresql.org/docs/current/sql-select.html) documents `SKIP LOCKED`, which lets several workers take different rows from a queue like table. Checked 2026-12-28.

## Interview angle

1. You save an order and publish an event. What can go wrong? *Hint:* stop the process after each line. *Follow-up:* does publishing first help?
2. Why not wrap both in one transaction? *Hint:* who would commit the message? *Follow-up:* what do two phase commits cost?
3. What does the outbox guarantee, and what does it not? *Hint:* count the deliveries after a crash. *Follow-up:* who deals with the repeats?
4. How does the consumer know it has seen an event? *Hint:* what stays the same across sends? *Follow-up:* where is that record committed?
5. Events for one order must arrive in order. What do you do? *Hint:* think about one failing row. *Follow-up:* what happens to other orders meanwhile?
6. You run three relays for speed. What changes? *Hint:* two of them read the same row. *Follow-up:* what happens to ordering?
7. The outbox table has grown very large. What now? *Hint:* what are sent rows still for? *Follow-up:* how do you delete without hurting writes?
8. The broker was down for an hour. Walk through recovery. *Hint:* where did the events wait? *Follow-up:* what do you alert on?

## Red flags

- Publishing inside the database transaction and calling it safe.
- Claiming that a queue delivers exactly once.
- A consumer with no way to recognise a repeat.
- Skipping a failed row and carrying on for the same order.
- No alert on the age of the oldest unsent row.

## Challenges

1. **`relayByOrder`**: takes the store and the broker. When publishing a row fails, later rows of the same order wait, and rows of other orders are still sent. It marks what it sent and returns how many.
2. **`createVersionedConsumer`**: returns `handle`, which applies an event only if its version is higher than the last one applied for that order and says whether it did, and `version(order)`. Dropping an older version is safe only because each event is taken to carry the whole order.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/172-outbox-that-survives-a-crash).

## Go further

Chapter 165 is the receiving side of webhooks, where repeats also arrive. The Casebook's guide on [webhooks and the outbox](https://frontendcasebook.com/guides/backend/webhooks-and-outbox/) covers the same pattern for a design round.
