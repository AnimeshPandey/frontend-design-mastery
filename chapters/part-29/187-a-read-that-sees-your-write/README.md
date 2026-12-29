# 187 · A Read That Sees Your Write

> Level: L6 · Part 29 · Builds on: 162, 180

## The problem

A user changes their email address and saves. The server redirects to the settings page, which shows the old address. They think the save failed. Then they change their name on the same page and save again, and the form sends every field back, old address included. The new address is gone and no request failed.

The write went to the primary database. The page was read from a replica that had not replayed it yet. In the demo, 2,000 users save once and read three times against two replicas, and 397 of the 6,000 pages are old.

## How it works

![Diagram: write, then replica, then read](diagram.svg)

A replica is usually a little behind. It can also stop replaying for seconds. PostgreSQL does this on purpose: when replaying a change would cancel a query running on the standby, it can hold the replay back up to `max_standby_streaming_delay`. `lagging` builds replicas that are mostly close and now and then stop. `copiedUpTo` says how far one has got.

`simulate` sends each read somewhere. What the last two give a user is called session consistency: their own reads never miss what they wrote or saw.

- **Any replica.** 397 old pages. 29 of them lack a change the same user had already been shown, because the next read landed on the other replica.
- **The primary for a while after a write.** This is called pinning. Pinned for 1 second, old pages fall to 59, and all 59 are changes that had appeared and then vanished. Pinned for 5 seconds they fall to none, with 66.7% of reads on the primary.
- **A replica that has my position.** The write returns how far the primary's log had got. The browser or the server sends it back, and a read uses a replica that has reached it, otherwise the primary. Each read returns its position too, and the token keeps the newer one. No old pages, and 1.3% of reads on the primary.
- **The same, waiting a little.** If the chosen replica will have the commit within 200 ms, wait for it. The primary takes 1.0%.

PostgreSQL 19 can do the waiting inside the database. After the commit, read the position with `pg_current_wal_insert_lsn()`. On the replica, run `WAIT FOR LSN '...' WITH (TIMEOUT '200ms', NO_THROW)` before the query, outside any transaction that already holds a lock or a snapshot. It returns `success`, `timeout` or `not in recovery`, and the application decides what to do with the last two.

**The position is not enough after a failover.** A promoted replica starts a new timeline at the last commit it had. It then counts on past the numbers the old primary used, so a plain comparison says your commit is there when it never arrived. The reference page warns that `WAIT` compares only the number. `standing` keeps the timeline in the token and answers `lost`, which is the honest answer: ask the user to save again.

## The code

- [`lagging`, `copiedUpTo`, `arrivesAt`](a-read-that-sees-your-write.ts): replicas that fall behind
- [`simulate`, `STRATEGIES`](a-read-that-sees-your-write.ts): where each read goes and what it sees
- [`standing`, `newer`](a-read-that-sees-your-write.ts): positions across a failover
- [`saveForm`](a-read-that-sees-your-write.ts): how an old page undoes a save

## Run it

```bash
npx tsx chapters/part-29/187-a-read-that-sees-your-write/demo.ts
npx vitest run chapters/part-29/187-a-read-that-sees-your-write
```

<!-- demo-output:start -->
```text
2,000 users save once and read three times, with two replicas

RESULT: where a read goes               old pages  change vanished  on the primary  longest wait
        any replica                           397               29            0.0%          0 ms
        primary for 1 s after a write          59               59           33.3%          0 ms
        primary for 5 s after a write           0                0           66.7%          0 ms
        always the primary                      0                0          100.0%          0 ms
        replica that has my position            0                0            1.3%          0 ms
        the same, waiting up to 200 ms          0                0            1.0%        200 ms
An old page, then a save

RESULT: first save  {"name":"Ada","email":"ada@new.example"}
        second save {"name":"Ada L.","email":"ada@old.example"}
        the new email address is gone, and no request failed
A failover: replica r2 is promoted with commits up to 90 of 100

RESULT: a user who saw commit 95 on timeline 1: the number says yes, the timeline says lost
        a user who saw commit 80 on timeline 1: the number says yes, the timeline says has it
```
<!-- demo-output:end -->

## Trade-offs

| Where a read goes | What you pay | Where it fails |
|---|---|---|
| Any replica | Nothing | Every read soon after a write can be old |
| Primary after a write | The primary takes the reads it was spared | A pause longer than the pin |
| Always the primary | The replicas serve no reads | Commits lost in a failover |
| Replica with my position | A token to carry, and each replica's replay position | A request that loses the token, such as another device |
| Wait for the replica | Latency, up to the timeout | A long pause, so keep the fallback |
| Commit waits for the replicas (`synchronous_commit = remote_apply`) | Every write waits for them | A slow or missing standby stalls writes |

**Model limits:** one primary and two replicas, lag made of a fixed delay plus one pause per period, a commit position measured in time, and no load: the model counts reads on the primary and does not slow it down. Another user's reads are not protected by your token. The counts show how the strategies differ, not what your system will see.

## How it's done in production

- [PostgreSQL 19: WAIT](https://www.postgresql.org/docs/19/sql-wait.html): waiting on a replica for a log position, the return values, and the warning about timelines (checked 29 Dec 2026)
- [PostgreSQL: hot standby](https://www.postgresql.org/docs/19/hot-standby.html): standbys are eventually consistent, and replay can be held back for running queries
- [PostgreSQL: synchronous_commit](https://www.postgresql.org/docs/19/runtime-config-wal.html): `remote_apply` makes a commit visible on the standbys before it returns
- [Cloudflare D1: read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/): a session bookmark sent with the request, the same token idea as a product
- [DynamoDB: read consistency](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html): eventually consistent reads by default, strongly consistent reads on request

## Interview angle

1. A user saves a setting and the next page shows the old value. Where do you look? *Hint:* Where did the write go, where did the read go, and what came between: a replica, a cache, a CDN, the client's own state. *Follow-up:* How do you prove which one from logs?
2. Is sending that user to the primary for one second enough? *Hint:* It hides the problem on the redirect and not on the next visit; here all 59 old pages came after a page that had shown the change. *Follow-up:* How would you choose the window from lag measurements?
3. What is in the token, and who carries it? *Hint:* The log position and the timeline, in a cookie or a response header the client sends back. *Follow-up:* The user saves on a phone and reads on a laptop. What now?
4. Why can a replica go quiet for seconds when the network is fine? *Hint:* Replay waits for a running query, or a large change takes long to apply. *Follow-up:* What do you lose by cancelling the query instead?
5. After a failover the new primary's position is past the token. Is the write there? *Hint:* Not if it was past the fork; the numbers are reused. *Follow-up:* What do you tell the user?
6. Would synchronous replication solve this? *Hint:* `remote_apply` does, on the standbys each commit waited for, at the price of every write waiting. A standby that was not one of them can still be behind. *Follow-up:* What happens when one of them is down?
7. What else gives a user old data after their own write? *Hint:* An HTTP cache, a server cache filled from a replica, an optimistic UI that was overwritten. *Follow-up:* Which of them would your token fix?
8. Which reads in your product may be old, and which may not? *Hint:* Sort by what the user does next: a balance before a payment is not a follower count. *Follow-up:* How do you stop a new endpoint from choosing wrongly?

## Red flags

- Saying "eventual consistency" and stopping, with no plan for the user who just wrote
- A fixed sleep before the redirect
- Pinning for a time chosen without looking at lag
- Comparing log positions across a failover
- A settings form that sends back fields the user did not change
- Waiting for a replica with no timeout or fallback

## Challenges

1. **`pickServer`**: given the token, the replicas with how busy each is, and the forks, return the name of the least busy replica that has the write, `"lost"` if the write cannot exist any more, and `"primary"` otherwise.
2. **`pinFor`**: given reads with the time since the write and the replica lag at that moment, return the shortest pin in milliseconds that leaves at most the allowed share of reads old. A read is old when the lag is longer than the time since the write and the pin did not cover it.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/187-a-read-that-sees-your-write).

## Go further

- [Chapter 180](../180-cache-that-stays-honest/): the same stale answer from a cache
- [Chapter 162](../162-durable-agent-runs/): a log that is the source of truth, and what replaying it costs
- [Chapter 165](../165-webhooks-that-arrive-twice/): the other half of a write that may have happened
