# ADR 0010: Agents act with exchanged, down-scoped tokens and per-action approvals, never the user's own token

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** identity team, AI platform team
- **Consulted:** security, three product teams shipping agents, compliance, customer support

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Product teams are shipping agents that act for people: an assistant that files tickets, updates records and sends email, and a background agent that books travel. The first versions called our APIs with the user's own session token, forwarded from the browser. In the chapter 109 model, prompt injections in 8% of runs led to 380 of 788 injected actions running with that token, and the audit log named only the user, so nobody could tell what the agent did from what the person did. A team that switched to a service account for its agent made it worse: all 788 ran, 408 of them on other users' data, and a leaked token worked for 172,800 API-minutes. Agents call other agents and services, and passing the user's token along every hop left 2,534 tokens usable at services that never needed them. Approvals were added ad hoc: one team asked before every write, 2.45 prompts a task, and people approved by reflex, so 29 irreversible bad actions per 1,000 tasks still ran.

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (the user's session token, forwarded to the agent) | none | 380 of 788 injected actions run; the log names only the user | high: an injection acts with everything the user can do | two-way |
| A service account per agent with broad access | low | 788 of 788 run, 408 on other users' data; a leaked token works for 172,800 API-minutes | very high: one agent compromise reaches every customer | two-way, but a breach is not |
| Exchanged tokens per task: the task's scopes and APIs, 5 minutes, bound to the agent's key, with the user and the agent both named | medium: a token exchange endpoint, scopes per tool, key management for agents | 81 of 788 run; a leaked token is worth 0 API-minutes; the log names both (chapter 109) | low: exchange adds 15 ms a hop | two-way: tokens are short-lived, so the scheme can change without migration |
| Exchanged tokens plus approvals for consequential actions only, showing what will happen | medium, plus an approval service and UI | 0.41 prompts a task; 10 irreversible bad actions per 1,000 tasks instead of 29 (chapter 109) | low | two-way |

## Decision

Agents never hold the user's session token. To act, an agent exchanges the user's token for one scoped to the task: only the scopes and APIs its tools need, valid for 5 minutes, bound to the agent's key, and carrying both the user as subject and the agent as actor (OAuth 2.0 token exchange, RFC 8693, with resource indicators, RFC 8707). Every hop in a chain exchanges again; the authorization server only narrows scope and lifetime, never widens them, and checks that the acting agent is one the user allowed, which stopped all 89 widened chains and 68 with an unallowed agent for 53.0 ms a chain. Each tool declares whether it is read-only or consequential; consequential actions (payments, sending, deleting, sharing data) pause the run for an approval that states the exact action, amount, recipient and data (chapter 108). Background agents park while they wait and carry idempotency keys on every side effect (chapter 110). We give up the simplicity of one token and accept an exchange on every hop.

## Consequences

- Every API declares scopes small enough for one tool; teams map each tool to its scopes before it ships.
- The audit log records the subject, the actor chain and the approval id for every agent action, so support can answer "did I do this or did the agent?".
- The approval UI is a shared component with a fixed format; product teams cannot ship "Allow the agent to continue?" prompts.
- Revoking an agent revokes its key; outstanding tokens die within 5 minutes.
- Agents that call third-party services use those services' own delegation (their OAuth flows), never a stored password or card number.

## Fitness function

- A contract test fails if any agent request reaches an API with a token whose subject and actor are the same, or whose lifetime exceeds 5 minutes.
- A chain test exchanges a token across three hops, asks for a wider scope at the second, and expects a refusal.
- A replay test sends a captured token from a different key and expects a refusal.
- An approval test runs a consequential tool and expects the run to park, with the approval showing the action, amount and recipient, and nothing executed before approval.
- A weekly report counts prompts per task and approvals given in under one second; a rise in either means approvals are becoming a reflex.

## Revisit when

- An identity-chaining or agent authorization standard is published and supported by our identity provider, so we can adopt it instead of our own profile.
- Exchange latency becomes a large share of agent step time, so cached exchanges per task are worth their risk.
- People ask for standing grants ("always let it book trains under €100"), which need a policy model rather than per-action approvals.
