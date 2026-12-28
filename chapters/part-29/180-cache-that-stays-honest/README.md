# 180 · A Cache That Stays Honest

> Level: L5 · Part 29 · Builds on: 169, 175

## The problem

**Design round.** A product page reads its price from the database, and the database is struggling. Put a cache in front of it.

Questions worth asking first: how old may a price be? How often does it change, and who changes it? What happens at the moment a popular entry expires? What does the shop owe a buyer who was shown the wrong price?

The first version is the cache aside pattern: look in the cache, on a miss read the database and store the answer, and after a write delete the entry. It is a good default with two gaps, and both need traffic to show.

## How it works

![Diagram: miss once and load once for everyone waiting, then on a write, delete the entry and raise its generation, then keep a reply only if the generation has not moved](diagram.svg)

**Stampede.** When a busy entry is missing, every request that arrives before the first reply also misses, and all of them query the database. The fix is to keep the load in flight and let the others wait for it. This is often called single flight or request coalescing.

**Stale fill.** A read asks the database, the reply is slow, and meanwhile the value changes and the entry is deleted. The reply then lands and is stored: the old value, after the delete, until it expires.

Single flight makes the second problem worse in one way. A caller who arrives after the write joins the load that started before it, and receives the old value although the change was already made.

A generation number per key handles both. A write raises it. A load remembers the number it started under and stores its reply only if the number is the same, and a write also drops the load in flight so that later callers start their own.

## The code

[`cache-that-stays-honest.ts`](cache-that-stays-honest.ts) has a database that holds its replies until told and then answers the newest first, so the oldest read is the slow one on every run, and a cache with the three policies.

## Run it

```bash
npx tsx chapters/part-29/180-cache-that-stays-honest/demo.ts
npx vitest run chapters/part-29/180-cache-that-stays-honest
```

<!-- demo-output:start -->
```text
100 callers miss at once, then a price changes from 10 to 12 during a read
policy                         database reads  late reader got  cache serves
-----------------------------  --------------  ---------------  ------------
plain                          100             12               10          
single flight                  1               10               10          
single flight and generations  1               12               12          

RESULT: sharing one load stops the stampede
        it also hands the old price to a caller who arrived after the change
        a generation number per key refuses the old fill and starts a new load
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Expiry only | Nothing to wire into writes | Old values for as long as the expiry |
| Delete on write | Changes show soon | Every writer must remember, and the stale fill remains |
| Single flight | One query for any number of waiters | One slow or failed load is everyone's |
| Serve stale while refreshing | No waiting on expiry | Readers see old values by design |
| Spread expiry times with a random part | Keys do not all expire together | Does nothing for one very hot key |

**Model limits:** one process and one cache. With several servers the load in flight is shared only inside each server, so a hot key costs one query per server. The generation must then live in the shared cache. Read it on every miss and share a load only between callers who read the same number, and check it again in the operation that stores the value. A write can also succeed and the delete fail, which is why entries still need an expiry.

## How it's done in production

- [Microsoft: cache aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside) updates the data store first and then removes the cached item. Checked 2026-12-29.
- [AWS Builders' Library: caching challenges](https://aws.amazon.com/builders-library/caching-challenges-and-strategies/) describes the thundering herd and request coalescing. Checked 2026-12-29.
- [Redis: client side caching](https://redis.io/docs/latest/develop/reference/client-side-caching/) walks through a race where the invalidation arrives before the reply to the read. Checked 2026-12-29.
- [Go: singleflight](https://pkg.go.dev/golang.org/x/sync/singleflight) suppresses duplicate calls and has `Forget`, so a later caller can start a new one. Checked 2026-12-29.
- [RFC 5861](https://www.rfc-editor.org/rfc/rfc5861) defines `stale-while-revalidate` for HTTP caches. Checked 2026-12-29.

## Interview angle

1. Where do you put the cache and what goes into it? *Hint:* start from the read that hurts. *Follow-up:* what must never be cached?
2. A hot key expires. What does the database see? *Hint:* count the requests during one query. *Follow-up:* what changes with twenty servers?
3. After a write, do you delete the entry or set it? *Hint:* think of two writers finishing out of order. *Follow-up:* what if the delete fails?
4. How can the cache hold an old value just after a delete? *Hint:* draw a slow read on a timeline. *Follow-up:* does a short expiry solve it?
5. Single flight is in place. What new risk did you add? *Hint:* ask who joins a load that is already running. *Follow-up:* and if that load never returns?
6. The cache is down. What happens? *Hint:* every read still has to go somewhere. *Follow-up:* how do you protect the database while it refills?
7. How do you know the cache is worth having? *Hint:* measure more than the hit rate. *Follow-up:* what would make you remove it?
8. A price shown from cache differs from the one at checkout. What do you do? *Hint:* decide which read must be exact. *Follow-up:* what do you tell the buyer?

## Red flags

- An expiry chosen without asking how old the value may be.
- Setting the new value in the cache after a write and calling it consistent.
- A shared load that stays in the map after it fails.
- Keys built without the tenant or user, so one person sees another's data.
- A plan that depends on the cache never being empty.

## Challenges

1. **`coalesce`**: takes an async loader by key and returns a function that shares the call in flight for each key, and forgets it once it settles, whether it worked or not.
2. **`freshness`**: takes `{ storedAt, now, maxAge, staleWhileRevalidate }` in seconds and returns `"fresh"`, `"stale"` or `"gone"`. An age equal to a limit has passed it.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/180-cache-that-stays-honest).

## Go further

Chapter 175 covers reading long lists while they change. The Casebook's guide on [caching and stampedes](https://frontendcasebook.com/guides/backend/caching-and-stampedes/) covers expiry choices and early refresh.
