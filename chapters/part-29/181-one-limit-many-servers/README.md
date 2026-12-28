# 181 · One Limit Across Many Servers

> Level: L6 · Part 29 · Builds on: 115, 169

## The problem

**Design round.** A public API allows each customer a set number of requests in a period. It runs on several servers behind a load balancer. Design the limit.

Questions worth asking first: per what, a key, a user or an address? What is the limit protecting, a database, a bill or fairness between customers? Is a short burst fine? Must the count be exact? What should happen if the counter cannot be reached?

The first version is a counter in memory with a timer. On one server it works. On four it allows four times the limit, and the number changes whenever the fleet does.

## How it works

![Diagram: pick the key the limit belongs to, then count in one shared place in one step, then refuse with when to come back](diagram.svg)

Put the count where every server can reach it, and make checking and counting a single operation. Reading the number and writing it afterwards looks the same in a test with one request at a time and fails when requests arrive together.

Then choose how to count:

- **Fixed window.** One number per period. Cheap, and it lets twice the limit through around the edge.
- **Sliding log.** Remember each request's time. Exact, and it stores as many entries as the limit.
- **Sliding window from two counters.** Weight the previous window by how much of it is still in view. Close to exact for two numbers.
- **Token bucket.** A burst up to the capacity, then a steady refill. It separates the two questions of how fast and how much at once.

A refused request gets status 429, and `Retry-After` can say how long to wait. A client that is told when to return retries less.

## The code

[`one-limit-many-servers.ts`](one-limit-many-servers.ts) has five limiters that decide a batch of requests arriving in the same instant.

## Run it

```bash
npx tsx chapters/part-29/181-one-limit-many-servers/demo.ts
npx vitest run chapters/part-29/181-one-limit-many-servers
```

<!-- demo-output:start -->
```text
limit: 10 in 10 seconds. 4 servers. 40 requests at second 9, 40 more at second 10
limiter                     at 9 s  at 10 s  within 1 s
--------------------------  ------  -------  ----------
one counter in each server  40      40       80        
shared, read then write     40      40       80        
shared window, one step     10      10       20        
shared sliding log          10      0        10        
shared token bucket         10      1        11        

RESULT: counting in each server multiplies the limit by the number of servers
        a fixed window lets twice the limit through at its edge
        read then write lets a whole burst through
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Count in each server | No extra call | The limit depends on how many servers there are |
| One shared store | The right number | A network call on every request, and a new thing that can fail |
| Local share of the limit | Fast | Wrong when traffic is uneven across servers |
| Fail open when the store is down | Customers are not punished for your outage | Nothing is protected while it lasts |
| Fail closed | The backend stays protected | Your outage becomes theirs |

**Model limits:** a batch stands in for requests that race, and time is a number passed in. A real shared store adds latency and can lose counts when it fails over. Use the store's clock or one clock for the decision, because servers disagree about the time.

## How it's done in production

- [Stripe: rate limiters](https://stripe.com/blog/rate-limiters) describes token buckets kept in one place, and limiters written to fail open. Checked 2026-12-29.
- [Redis: INCR](https://redis.io/docs/latest/commands/incr/) shows rate limiters built on an atomic increment and the race conditions to avoid. Checked 2026-12-29.
- [Cloudflare: counting things](https://blog.cloudflare.com/counting-things-a-lot-of-different-things/) explains the estimate from two windows and reports how often it was wrong on their traffic. Checked 2026-12-29.
- [RFC 6585: 429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585#section-4) allows a `Retry-After` header. Checked 2026-12-29.

## Interview angle

1. What is the limit for? *Hint:* name what breaks without it. *Follow-up:* does that change what you count?
2. Why is a counter in each server not enough? *Hint:* multiply the limit by the server count. *Follow-up:* when would you accept it anyway?
3. Two requests arrive together with one slot left. What happens? *Hint:* look for a gap between the check and the count. *Follow-up:* how does your store close it?
4. Which counting algorithm do you pick, and why? *Hint:* start with whether bursts are allowed. *Follow-up:* what does each one store per customer?
5. What happens at the edge of a fixed window? *Hint:* send the limit twice, a second apart. *Follow-up:* does anyone care?
6. The shared store is down. Allow or refuse? *Hint:* ask what the limit protects. *Follow-up:* would login differ from search?
7. One customer sends most of the traffic. What gets hot? *Hint:* find where their key lives. *Follow-up:* how would you split that key?
8. What does a refused client see and do? *Hint:* tell it when to come back. *Follow-up:* what stops them all returning at once?

## Red flags

- A counter in process memory for a service with more than one instance.
- Reading the count, comparing, then writing it.
- Limiting by address alone, so an office shares one limit and an attacker has many.
- No answer for the counter being unreachable.
- Refusing with no status a client can act on.

## Challenges

1. **`allowsSliding`**: takes `{ previous, current, elapsed, max, windowSeconds }`. Estimate the count in the last window as the current count plus the previous one weighted by the part of it still in view, and allow a request while the estimate is under `max`.
2. **`retryAfter`**: takes `{ tokens, max, windowSeconds }` for a bucket that refills `max` tokens each window. Return the whole seconds until it holds one token, or `0` if it does now.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/181-one-limit-many-servers).

## Go further

Chapter 169 limits spend in tokens before a model call. The Casebook's [rate limiter design round](https://frontendcasebook.com/guides/system-design/rate-limiter/) covers the wider system.
