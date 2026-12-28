# 169 · Token Budget That Holds

> Level: L5 · Part 29 · Builds on: 165

## The problem

A product gives each customer a budget of model tokens. Before a call, the server checks that the customer is under the limit. After the call, it adds what was used. With one call at a time it can pass the limit by one call at most.

The demo sends 300 calls, five a second, each running for ten seconds, against a limit of 100000 tokens. Around fifty calls are in flight at once, and each passes a check that cannot see the others. The provider bills 175333 tokens. The design that sets the worst case aside first bills 98731.

## How it works

![Diagram: hold the worst, then call the model, then settle the figure](diagram.svg)

Spend is only known after a call, and the decision has to be made before it. So the budget keeps two numbers: what is spent, and what is on hold.

1. **Hold the worst case.** `start` sets aside the input tokens plus the most output the call may produce, and refuses if spent plus held plus this would pass the limit.
2. **Settle with the real figure.** `finish` drops the hold and adds what was used. A repeat of the same report changes nothing, and a second `start` for a running id answers no, so a retried request does not call the model twice.
3. **Cancel what never ran.** A call refused by the provider used nothing, so `cancel` frees its hold. A stream that failed part way did use tokens, so report those with `finish`.
4. **Give every hold an end.** A server that dies never reports. In the demo a hold with no expiry leaves 3511 tokens stuck.
5. **Decide what an expired hold means.** Releasing it bills 101501, over the limit, because the lost calls did use tokens. Charging it keeps the count on the safe side: 99611 counted for 98731 billed. A late report then replaces the charge with the real figure.
6. **Outlive the call.** A hold that is released after 5 seconds, while calls run for 10, gives the room away again and bills 135028.

`createTokenBudgetThatHolds` keeps all of this in one process. With several servers, the check and the hold must be one step in a shared store. In SQL that can be a single `UPDATE` whose `WHERE` clause repeats the rule. In PostgreSQL at the default isolation level, a second `UPDATE` of the same row waits for the first and then checks the condition again against the new row.

## The code

- [`createNaiveBudget`](token-budget-that-holds.ts): check, call, then record
- [`createTokenBudgetThatHolds`](token-budget-that-holds.ts): hold, settle, cancel and expire

## Run it

```bash
npx tsx chapters/part-29/169-token-budget-that-holds/demo.ts
npx vitest run chapters/part-29/169-token-budget-that-holds
```

<!-- demo-output:start -->
```text
300 calls, 5 a second, each running 10 s, against a limit of 100000 tokens
design                         started  billed  counted  still held
-----------------------------  -------  ------  -------  ----------
check, call, then record       125      175333  167891   0         
hold, never expires            71       98731   96100    3511      
hold 30 s, then release        74       101501  98870    0         
hold 30 s, then charge         71       98731   99611    0         
hold 5 s, shorter than a call  97       135028  129249   0         

RESULT: Check then record bills 175333 tokens against 100000. Holding the worst case bills 98731.
        A hold that never expires leaves 3511 tokens stuck. Releasing after 30 s bills 101501 and counts 98870.
        Charging an unreported hold counts 99611 for 98731 billed. A 5 s hold bills 135028.
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Check, then record | Simple, refuses nobody early | Overspends by everything in flight |
| Hold the worst case | Stays under the limit if the hold covers the real use | Refuses calls that would have fitted |
| Hold an estimate from past calls | Fewer early refusals | Can pass the limit when a call runs long |
| Release an expired hold | Never blocks a customer wrongly | Forgets tokens that were used |
| Charge an expired hold | Count stays on the safe side | A customer can be charged for a call that never ran, until corrected |

The input count taken before a call is an estimate, so add a small margin to it. The `counted` column in the demo is what has been spent, without what is still on hold.

**Model limits:** the traffic, the token figures and the failure rates are invented. The budget runs in one process with a clock in whole seconds, so the race between servers is not shown, only the race between calls in flight. A provider also has its own rate limits, which count differently from your budget.

## How it's done in production

- [PostgreSQL: transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html) describes how a concurrent `UPDATE` waits and then checks its `WHERE` clause again. Checked 2026-12-28.
- [Redis: scripting with Lua](https://redis.io/docs/latest/develop/programmability/eval-intro/) states that a script runs atomically, so a script can check and hold in one step. Checked 2026-12-28.
- [Claude API: token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting) returns an input count before a call, and calls it an estimate. Checked 2026-12-28.
- [Claude API: rate limits](https://platform.claude.com/docs/en/api/rate-limits) estimates input tokens when a request starts and adjusts to the real number during it, and counts output as it is produced. Checked 2026-12-28.

## Interview angle

1. Each customer has a token budget and you see it overspent. The check is in the code. How? *Hint:* think about what is running at the moment of the check. *Follow-up:* how large can the overspend get?
2. You only know the cost after the call. What do you do before it? *Hint:* what is the most it can cost? *Follow-up:* where does the input figure come from?
3. A server dies between the call and the record. What happens to the budget? *Hint:* look at both answers, free the room or count it. *Follow-up:* how do you find the true figure later?
4. How long should a hold last? *Hint:* compare it with the longest call. *Follow-up:* what enforces that longest call?
5. The completion callback is delivered twice. What must be true? *Hint:* what tells one report from another? *Follow-up:* how long do you remember it?
6. Three servers share the budget. Where does the check happen? *Hint:* two reads can both say yes. *Follow-up:* what is the cost of one row per customer under heavy load?
7. Customers complain they are refused while budget remains. Why, and what can you change? *Hint:* add up what is on hold. *Follow-up:* what risk does your change add?
8. A stream is cut half way. What do you charge? *Hint:* did the model do the work? *Follow-up:* where do you get the figure if the last event never arrived?

## Red flags

- Reading the total, calling the model and writing the total back.
- A lock held for the whole model call, so one customer gets one call at a time.
- Holds that never expire.
- A hold that is released before a call can end.
- Treating the input count from before the call as the final bill.

## Challenges

1. **`createSharedBudget`**: called with a limit, a limit per user and the same options. Its `start` takes the id, the user, the worst case and the time, in that order, and no user's spend plus holds may pass their share.
2. **`estimateHold`**: called with the input count, past output counts and the output cap. Return the input plus the 95th percentile of past output, using the nearest rank. With fewer than 20 past calls, or when that figure is above the cap, use the cap in its place.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/169-token-budget-that-holds).

## Go further

Chapter 165 covers reports that arrive twice. The Casebook's guide on an [LLM gateway](https://frontendcasebook.com/guides/ai/llm-gateway/) puts budgets where every call already passes.
