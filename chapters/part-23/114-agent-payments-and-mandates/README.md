# 114 · Agent Payments and Mandates

> Level: L6 · Part 23 · Builds on: 89, 109, 53

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/114-agent-payments-and-mandates/).
<!-- casebook:end -->

## The problem

A retailer's assistant can now buy things for people: "running shoes, size 10, under $120, by Friday." The first version did what a browser extension would do. It stored the person's card, drove the merchant's checkout pages like a person, and paid when it reached the last page. Three things went wrong at once.

- **Nothing limited what the card could buy.** In 10,000 purchases, 18% of what the agent tried to buy was wrong: the wrong size, a price over the budget, a merchant planted by a prompt injection, or an order placed after the person no longer wanted it. The stored card charged 1751 of them.
- **The agent saw the total too late.** Driving the web checkout, it completed 91.4% of purchases, and 3,200 people were charged more than the price they had approved, because shipping and tax appeared only on the last page. The page text it read along the way carried injected instructions 171 times.
- **Retries paid twice.** When a payment call timed out, the agent retried it. The first call had often gone through, which added 516 duplicate charges. Generating a fresh idempotency key for each attempt changed nothing.

The person did approve something: a budget, a category, a deadline. The fix is to write that approval down in a form the merchant and the payment network can check, and to give the agent a checkout it can read instead of a web page it has to guess at.

## How it works

![Diagram: user, then open mandate, then agent](diagram.svg)

**Write the approval down as a mandate.** The Agent Payments Protocol (AP2, v0.2, now developed in the FIDO Alliance's Payments Technical Working Group) describes the person's approval as signed, verifiable credentials it calls mandates. A mandate is open while it holds constraints (a budget, allowed instruments, merchants, an expiry) and closed once it is bound to one finalized checkout and amount. A checkout mandate goes to the merchant; a payment mandate goes to the credential provider, the network and the merchant's payment processor, so each can check that the agent is allowed to pay for that checkout. `authorize` replays the 10,000 purchases under four policies:

- **a stored card** charges 1751 wrong purchases per 10,000 and never asks;
- **an open mandate** (budget, category or merchants, expiry, one use) stops the over-budget and late purchases and most injected merchants, and lets 746 through: the wrong items and, when no merchants are listed, the injected merchants that sell the same kind of thing;
- **asking the person to approve every closed mandate** takes 1.00 prompts per purchase and still lets 264 through, because people approve a familiar screen without reading it;
- **an open mandate plus approval only when the items differ from what the person named or the total is over $150** lets 182 through at 0.35 prompts. The rare prompt gets read.

**Give the agent a checkout API, not a checkout page.** The Agentic Commerce Protocol (ACP, maintained by OpenAI and Stripe) defines checkout sessions: `POST /checkout_sessions` creates one and returns line items, fees and the total, later calls update it, and `POST /checkout_sessions/{checkout_session_id}/complete` pays. The Universal Commerce Protocol (UCP) does the same through a manifest at `/.well-known/ucp`, with checkout, cart, catalog, identity linking and order capabilities, and supports AP2 mandates as an extension. `checkout` compares the paths. The API completes 99.1%, every fee is known before the person approves, and injected text drops from 171 to 34 because the agent no longer reads whole pages. ACP's delegated payment adds the last piece: instead of a card number, the agent gets a token limited to one checkout session, one merchant, a maximum amount and an expiry. A leaked card can spend $5,000 anywhere; a leaked token can spend $149 on average, at one merchant, once.

**Make a repeated payment the same payment.** `retries` replays 10,000 payments in which 5% of calls time out. ACP requires an `Idempotency-Key` on every POST, but the key has to be chosen well:

- **no key, or a new key per attempt**: 516 duplicate charges;
- **one key per checkout session**: the timeouts are fixed, but 198 runs that crashed after paying restarted, created a new session and paid again;
- **a single-use mandate checked by the processor**: 0, because the approval itself can be spent only once.

Key idempotency to the person's approval, not to the HTTP request.

## The code

- [`tasks`, `AUTH`, `authorize`, `blockedByOpen`](agent-payments-and-mandates.ts): what lets the agent pay, and what each policy stops
- [`CHECKOUT`, `checkout`](agent-payments-and-mandates.ts): web checkout against a checkout API and a scoped one-time token
- [`payments`, `RETRY`, `retries`](agent-payments-and-mandates.ts): idempotency keys and single-use mandates under timeouts and restarts

## Run it

```bash
npx tsx chapters/part-23/114-agent-payments-and-mandates/demo.ts
npx vitest run 114-agent-payments-and-mandates
```

<!-- demo-output:start -->
```text
MODEL: a shopping agent buying for people with budgets of $40-$300; a prompt costs the person 10 s
[1/3] 10,000 purchases: 82% right, 7% wrong item, 4% over budget, 4% an injected merchant, 3% after the person's window
what lets the agent pay                                                               wrong purchases charged, per 10,000  prompts per purchase  seconds of the person's time
------------------------------------------------------------------------------------  -----------------------------------  --------------------  ----------------------------
a stored card the agent can charge                                                    1751                                 0.00                  0.0
an open mandate: budget, category or merchants, expiry, one use                       746                                  0.00                  0.0
the person approves every closed mandate                                              264                                  1.00                  10.0
open mandate; the person approves the checkout if items differ or it costs over $150  182                                  0.35                  3.5
[2/3] 10,000 checkouts each way; 1% of runs leak the payment credential into a log or tool result
how the agent checks out                                                   completed  charged more than the person saw  met injected page text  a leaked credential can spend, on average
-------------------------------------------------------------------------  ---------  --------------------------------  ----------------------  -----------------------------------------
the agent drives the merchant's web checkout with the saved card           91.4%      3,200                             171                     $5,000 anywhere
a checkout API (ACP or UCP), the agent holds the card number               99.1%      0                                 34                      $5,000 anywhere
a checkout API and a one-time token for that session, merchant and amount  99.1%      0                                 34                      $149 at one merchant, once
[3/3] 10,000 payments; 5% of calls time out and are retried, the timed-out call had landed 60% of the time; 2% of runs restart after paying
what makes a repeated payment the same payment    duplicate charges
------------------------------------------------  -----------------
no idempotency key                                516
a new key for every attempt                       516
one key per checkout session                      198
the single-use mandate, checked by the processor  0

RESULT: a stored card charged 1751 wrong purchases per 10,000; an open mandate stopped the over-budget, late and most injected ones (746); approving every checkout took 1.00 prompts and still let 264 through; the open mandate plus approval only when items differ or the total is over $150 let 182 through at 0.35 prompts
        driving the web checkout completed 91.4% and charged 3,200 people more than they saw; a checkout API completed 99.1% with every fee known before payment, and a one-time token cut what a leaked credential can spend from $5,000 anywhere to $149 at one merchant
        with no key, or a new key per attempt, there were 516 duplicate charges; one key per checkout session left the 198 from runs that restarted, and only a single-use mandate checked by the processor reached 0
```
<!-- demo-output:end -->

## Trade-offs

Open mandates need a person to state limits up front, and many people do not know their budget or size until they see options; the product has to collect constraints without turning every purchase into a form. Prompting on exceptions depends on the agent knowing what the person meant: "items differ" only works when the mandate names items, which happened in 70% of tasks here. A checkout API only helps where merchants publish one, so an agent still needs a web fallback, and that fallback should get the narrowest mandate and always ask before paying. Scoped payment tokens move fraud risk off the card, but they add a call to the payment provider for every purchase and tie the merchant to providers that issue them. The protocols are young: AP2 is at v0.2, ACP calls itself beta, and the names of mandates changed between AP2 versions, so keep your own approval record behind an adapter instead of storing a protocol's message shape as your data model.

**Model limits:** each purchase is wrong in at most one way; a person notices a wrong cart with a fixed chance per prompt style; fees, failures and injections are independent per checkout; a restart always creates a new checkout session; a leaked card is spent to its full limit; amounts are drawn uniformly.

## How it's done in production

- [AP2 (Agent Payments Protocol)](https://ap2-protocol.org/) and [its repository](https://github.com/google-agentic-commerce/AP2): open and closed checkout and payment mandates as verifiable credentials
- [Agentic Commerce Protocol](https://www.agenticcommerce.dev/) and [its specification](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol/tree/main/spec): checkout sessions, delegated payment and required idempotency keys
- [Stripe: agentic commerce](https://docs.stripe.com/agentic-commerce) and [shared payment tokens](https://docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens): tokens granted to one seller and limited by currency, maximum amount and expiry
- [Universal Commerce Protocol](https://ucp.dev/latest/specification/overview/) and [UCP with AP2](https://ucp.dev/documentation/ucp-and-ap2/): the `/.well-known/ucp` manifest and mandates as an extension
- [Google: Under the hood of UCP](https://developers.googleblog.com/en/under-the-hood-universal-commerce-protocol-ucp/): how retailers expose checkout to agents
- [Visa Intelligent Commerce](https://developer.visa.com/docs/visa-intelligent-commerce): the network side of agent payments
- [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests): what a processor does with a repeated key

## Interview angle

1. Why not let a shopping agent use the person's stored card? *Hint:* Nothing limits what it buys: 1751 wrong purchases per 10,000 were charged, with no record of what the person allowed. *Follow-up:* What record would a card issuer need to settle a dispute?
2. What is the difference between an open and a closed mandate? *Hint:* Open holds constraints such as budget, merchants and expiry; closed is bound to one finalized checkout and amount. *Follow-up:* Which one does the merchant see, and which one the network?
3. Why not ask the person to approve every purchase? *Hint:* It costs 1.00 prompts per purchase and still let 264 through, because a screen seen every time stops being read. *Follow-up:* When would you ask on every purchase anyway?
4. When should the agent ask? *Hint:* When the checkout falls outside what the person named or over an amount: 182 wrong purchases at 0.35 prompts. *Follow-up:* Who sets the amount, and can the person change it?
5. Why give agents a checkout API instead of letting them use the website? *Hint:* 99.1% completion against 91.4%, all fees known before approval, and far less page text to inject into. *Follow-up:* What should the agent do at a merchant with no API?
6. What should a payment credential handed to an agent be limited to? *Hint:* One session, one merchant, a maximum amount and an expiry, usable once, so a leak is worth $149 instead of $5,000. *Follow-up:* Where do agent credentials usually leak?
7. The agent retries a timed-out payment with a fresh idempotency key. What happens? *Hint:* A new key per attempt is the same as no key: 516 duplicate charges. *Follow-up:* What should the key be derived from?
8. Why is a key per checkout session still not enough? *Hint:* A run that restarts after paying creates a new session and pays again; only a single-use mandate checked by the processor reached 0. *Follow-up:* How does the restarted run find out it already paid?

## Red flags

- An agent holding a raw card number or the person's saved payment method
- Approval prompts that show the item but not the final total with fees
- Asking on every purchase and calling that consent
- Agents scraping a merchant's checkout pages when the merchant offers an API
- Idempotency keys generated per HTTP attempt
- No record of what the person allowed, so every dispute is one person's word against another's
- Storing a protocol's message format as the product's data model while the protocol is at v0.2

## Challenges

1. **`checkCheckout`**: check a final checkout against an open mandate. Amounts are whole minor units: throw a `RangeError` for a fractional or negative amount (including the mandate's limits) or a quantity below 1. Then fail, in this order, with `wrong mandate`, `expired` (now after `notAfter`), `already used`, `currency` (compared without case), `merchant` (only when the mandate lists merchants), `category`, `item` (when the mandate lists items, every line needs an item with the same SKU and, if the item names a size, the same size) and `over budget` (lines plus shipping plus tax above `maxTotal`). On success return the total and whether it is above `approveAbove`.
2. **`createProcessor`**: a payment processor where a repeated payment is the same payment. `pay` with a key it has seen returns the first charge with `replayed: true`, or throws `idempotency key reused with a different request` if the mandate, merchant or amount differ. A new key for a mandate that already paid throws `mandate already used`. Charges get ids `ch_1`, `ch_2` and so on per processor, and `charges()` lists them in order.

```bash
npx vitest run --config vitest.challenges.config.ts 114-agent-payments-and-mandates
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-23/114-agent-payments-and-mandates).

## Go further

- [Chapter 109](../../part-22/109-delegated-authority-for-agents/) (delegated authority for agents): the same idea for API tokens
- [Chapter 89](../../part-20/89-tool-calls-and-human-in-the-loop/) (tool calls and the human in the loop): what the approval screen must show
- [Chapter 53](../../part-14/53-client-resilience-patterns/) (client resilience patterns): idempotency and retries in general
- [Chapter 110](../../part-22/110-background-agents-and-durable-runs/) (background agents and durable runs): why runs restart, and how they resume
- [Chapter 115](../115-recognizing-agent-traffic/) (recognizing agent traffic): how the merchant knows which agent is calling
