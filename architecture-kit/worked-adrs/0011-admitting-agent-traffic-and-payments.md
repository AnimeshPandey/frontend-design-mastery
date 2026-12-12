# ADR 0011: Shopping agents are admitted by verified signature and pay through a checkout API with single-use mandates

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** commerce platform team, edge and security team
- **Consulted:** payments, fraud, customer support, legal, two agent operators

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Shopping agents now place a growing share of our orders. Most drive the human checkout through a browser, and a few call an internal API we opened for one partner. In the chapter 114 model, driving the web checkout completed 91.4% of purchases and charged 3,200 people more than they saw, because fees appeared only on the last page. One partner stored shoppers' cards and charged them on the agent's say-so: 1751 wrong purchases per 10,000, and a leaked credential could spend $5,000 anywhere. Retries after timeouts charged 516 payments twice. At the edge we recognized agents by User-Agent string and gave them a higher rate limit; in the chapter 115 model that treated 8,434 bot requests as agents, and a scraper using an agent's name took 5,341 of that agent's hourly quota while the real agent had 4,406 normal requests refused. Fraud and support could not tell an agent order from a person's.

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (agents drive the web checkout, recognized by User-Agent) | none | 91.4% completed; 3,200 surprise totals; 8,434 bot requests treated as agents | high: spoofed agents get agent limits; fees surprise shoppers | two-way |
| Block agents entirely | low | no agent orders; bots unaffected because they already pretend to be people | high: lost sales, and agents move to competitors | two-way |
| A checkout session API with one key per session, agents recognized by published IP ranges | medium | 99.1% completed with fees known first; 198 double charges remain; 2,869 bot requests still treated as agents and 3,987 agent requests missed (chapters 114, 115) | medium: shared hosting and stale lists | two-way |
| A checkout session API that accepts only single-use payment tokens bound to the session and mandate, agents verified by Web Bot Auth signatures, limits per operator and per end user | high: a session API, a token and mandate check with the payment provider, signature verification at the edge | 0 double charges; a leaked token is worth $149 at one merchant; 0 bot requests treated as agents; 0 normal agent requests refused (chapters 114, 115) | low: operators must sign; unsigned agents fall back to normal bot defenses | two-way: the web checkout stays for people |

## Decision

Agents buy through a checkout session API. A session returns the full priced state, including fees, taxes and delivery, on every call, so nothing is added at payment. Completion accepts only a single-use payment token from the shopper's payment provider, scoped to this merchant, this session's total and a short expiry, together with an `Idempotency-Key`; a second completion for the same mandate is refused, which took double charges from 516 to 0. Purchases outside the shopper's mandate (different items, a total above their limit, a new address) go to a confirm handoff page that states exactly what will be bought; with approval only on exceptions, 182 wrong purchases per 10,000 got through at 0.35 prompts each (chapter 114). At the edge, an agent is whatever verifies under Web Bot Auth: a signature over `@authority` and `signature-agent`, a key from the operator's directory re-fetched on an unknown keyid at most once per agent every 5 minutes, validity of 5 minutes with nonces remembered. Rate limits are keyed on the verified operator and on the end user the agent reports, which held a runaway task to 500 requests with no normal request refused (chapter 115). A request that claims to be an agent without a valid signature is treated as a bot. We give up agents that cannot sign or pay with tokens, and accept running our own verification and mandate checks.

## Consequences

- The checkout service becomes the single place that prices an order; the web checkout calls it too, so people and agents see the same totals.
- The edge owns a key directory cache and a nonce store shared across regions.
- Every agent order records the operator, the mandate, the session history and the payment token's id, shown in one support timeline.
- Account linking for member prices uses narrow, revocable tokens per agent (ADR 0010), listed in the shopper's settings.
- The list of admitted operators has an owner in commerce, reviewed quarterly with fraud.

## Fitness function

- A contract test completes the same checkout twice with the same mandate and different idempotency keys, and expects the second to be refused.
- A pricing test compares the total returned at session creation with the amount charged, and fails on any difference not caused by an update the agent made.
- An edge test sends a known operator's User-Agent without a signature and expects normal bot treatment, and sends a valid signature with a new keyid and expects one directory fetch.
- A replay test resends a signed request after 6 minutes, and again within the window with the same nonce, and expects refusals.
- A weekly report counts confirm-page approvals per checkout and approvals given in under one second.

## Revisit when

- Agent operators settle on one protocol (ACP, UCP or AP2) and our payment provider supports it end to end, so our own mandate checks can move to the provider.
- Web Bot Auth becomes an RFC with a registry of operators, so the admitted-operator list can follow it.
- Agent orders pass 20% of the total, or fraud on agent orders differs from people's, so limits and checks need their own tuning.
