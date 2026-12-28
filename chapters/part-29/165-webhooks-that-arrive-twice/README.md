# 165 · Webhooks That Arrive Twice

> Level: L5 · Part 29 · Builds on: 158, 162

## The problem

A shop learns about payments through webhooks: the payment service calls an address on the shop's server. The first version of the handler reads the body, saves the order and, when the status says paid, sends the parcel.

In the demo that handler sends 217 parcels for 190 paid orders. The same message arrived twice. An older message arrived after a newer one and put the order back. Someone replayed a payment an hour later, and three payments were simply made up.

## How it works

![Diagram: check the signature, then record and answer, then apply by version](diagram.svg)

The network between two services promises very little. A message can come more than once, late, out of order, or from somebody else. The receiver has to hold up against each.

1. **Check the signature over the raw body.** `verify` follows the Standard Webhooks scheme: an HMAC of the message id, the time and the exact bytes. Compare in constant time. Parsing the JSON and writing it out again changes the bytes.
2. **Refuse old messages.** The time is part of what is signed, so it cannot be edited. `verify` allows 300 seconds. A retry is signed again with a new time.
3. **Record the id, then answer.** A repeat gets a 200 and no second action. A message that cannot be read is refused before its id is recorded. Answering quickly matters: a slow handler looks like a failed one. Some senders then send the message again. GitHub does not, so you have to ask for it.
4. **Work from a queue, and let only newer news win.** Each order carries a version. A message with an older version changes nothing.

In this demo the version check alone would catch a repeat. The id is what protects an action with no version to compare, such as adding points to an account.

The second receiver, `createReceiver`, does all four. It sends 185 parcels, none twice, and every order ends in the right status. The 5 paid orders it did not ship had already been refunded when the payment message arrived.

## The code

- [`sign`, `verify`](webhooks-that-arrive-twice.ts): the signature, the age limit and secret rotation
- [`createNaiveReceiver`](webhooks-that-arrive-twice.ts): trusts and applies
- [`createReceiver`](webhooks-that-arrive-twice.ts): checks, records, answers, then works

## Run it

```bash
npx tsx chapters/part-29/165-webhooks-that-arrive-twice/demo.ts
npx vitest run chapters/part-29/165-webhooks-that-arrive-twice
```

<!-- demo-output:start -->
```text
MODEL: 200 invented orders, 452 deliveries, 190 orders paid
receiver                 parcels  sent twice  never paid  wrong status  refused
-----------------------  -------  ----------  ----------  ------------  -------
trusts and applies       217      24          3           31            0      
checks, records, orders  185      0           0           0             8      

RESULT: deliveries: 452 for 409 events
        parcels from the first receiver: 217, for 190 paid orders
        parcels from the second: 185, none twice
        paid orders it held back: 5, of which already refunded: 5
        orders left in the wrong status: 31 against 0
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Do the work before answering | Simple, and some senders retry a failure for you | A slow job times out and runs again |
| Record, answer, work later | Fast answers, no repeated work | A queue to run and watch, and failures are now yours |
| Apply the state in the message | No call back to the sender | Needs a version, and a full state in every message |
| Treat the message as a hint and fetch the object | Always current | An extra call per message, and rate limits |
| Short age limit | Small window for a replay | A server with a wrong clock refuses good messages |

**Model limits:** one process, a set for the ids and an array for the queue. The delays, repeats and replays come from a seeded generator with rates chosen for the demo. Every message carries the whole order, which is why ignoring older versions is safe. A sender that reports only changes needs ordering or a fetch.

## How it's done in production

- The id has a unique index, and the id and the job are written in one transaction.
- Ids are kept at least as long as the sender retries. Stripe retries for up to three days in live mode.
- The handler answers fast. GitHub expects a 2xx response within 10 seconds, and Stripe's guide says to return one before any slow logic.
- Order is not promised. Stripe says so plainly, and suggests fetching the current object when you need it.
- Common practice is to move a job that keeps failing to a dead letter list that someone reads.
- GitHub does not redeliver a failed delivery by itself. Plan how you will ask for missed ones.
- A secret is changed by accepting two for a while. The Standard Webhooks header holds a list of signatures for this.

Sources, checked 28 December 2026: [Standard Webhooks specification](https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md), [Stripe webhooks](https://docs.stripe.com/webhooks), [GitHub webhook best practices](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks), [GitHub failed deliveries](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries).

## Interview angle

1. Your handler charged a customer twice. How? *Hint:* who decides to send a message again? *Follow-up:* where do you remember what you have done?
2. Why answer before doing the work? *Hint:* what does the sender do when you are slow? *Follow-up:* what can go wrong between the answer and the work?
3. How do you know a request really came from the sender? *Hint:* something only you two hold. *Follow-up:* why does the raw body matter?
4. A valid request is sent again a day later. What stops it? *Hint:* there are two separate defences. *Follow-up:* how long do you keep ids?
5. "Refunded" arrives before "paid". What do you do? *Hint:* which of the two is newer? *Follow-up:* what if messages carry only the change?
6. How do you change the signing secret without losing messages? *Hint:* for a while there are two. *Follow-up:* when is it safe to drop the old one?
7. One message makes your worker throw every time. What happens to the rest? *Hint:* think about what the queue does. *Follow-up:* who reads what you set aside?
8. Your service was down for six hours. How do you catch up? *Hint:* will the sender try again by itself? *Follow-up:* how would you notice a message that never came?

## Red flags

- A handler that checks no signature, or signs the parsed body.
- Work done before the answer, with no record of the message id.
- An assumption that messages arrive in order.
- Secrets compared with `===`.
- A retry loop with no limit and no place for failures.
- No way to find messages that were never delivered.

## Challenges

1. **`drain`**: it takes a list of jobs, a handler and a limit. The handler runs at once and fails by throwing. Try each job up to that many times. Return the jobs that worked as done and the rest as dead, each in the order they were given.
2. **`createSequencer`**: return a `push` function for changes numbered from 1. Each change has a seq number and an add amount. It returns the changes that are now ready, in order. It holds a change until those before it have arrived, and drops repeats.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/165-webhooks-that-arrive-twice).

## Go further

- Read [chapter 162](../162-durable-agent-runs/) for the same idea on the calling side: a key that makes a repeat safe.
- Add the fetch: treat each message as a hint, read the order from the sender and compare.
- Keep the ids in a store with an expiry, and decide what the expiry has to be.
