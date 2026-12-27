# 109 · Delegated Authority for Agents

> Level: L6 · Part 22 · Builds on: 73, 89, 93

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/109-delegated-authority-for-agents/).
<!-- casebook:end -->

## The problem

An enterprise assistant acts for its users across four APIs: mail, CRM, files and payments. A user asks it to update a deal in the CRM; it reads the deal, drafts an email, and hands part of the work to a CRM agent, which calls the CRM API. Every one of those calls needs authority, and the first version took the shortest path to it:

- **The assistant called APIs with the user's own session token.** It could do anything the user could, anywhere, for 8 hours. When a prompt injection in a document asked it to send mail or make a payment, 380 of 788 injected actions ran, and the audit log said the user did them.
- **The background jobs used a service account.** It could act on any user's data: all 788 injected actions ran, 408 of them on other users' data, and the log could not say for whom.
- **Sub-agents received the token the assistant received.** Every service in the chain held a token that worked at every other service: 2,534 such tokens per 1,000 chains.

An agent acts for one user on one task, and its tokens should say exactly that. Chapter 73 gave a browser a token for its user; this chapter gives an agent a token for one task.

## How it works

![Diagram: exchanged tokens, then per-action grants, then checked chains](diagram.svg)

**Exchange for a token that fits the task.** `token` runs 10,000 tasks that each need 1-2 of 6 scopes. OAuth 2.0 Token Exchange (RFC 8693) lets the assistant trade the user's token for a new one at the authorization server, with `grant_type=urn:ietf:params:oauth:grant-type:token-exchange`, the user's token as `subject_token`, and a token of its own as `actor_token`. The new token carries:

- **only the scopes the task needs**, at **only the API it calls** (the `resource` parameter of RFC 8707, which becomes the token's audience), for **5 minutes**;
- **an `act` claim naming the agent**, so the API and the audit log see both the user and the agent.

With it, 81 of 788 injected actions ran: those that asked for a scope the task already had, on the user's own data. A token that leaks into a log works for 6 API-minutes instead of 1,920. Binding the token to a key the agent holds (DPoP, RFC 9449) makes a leaked copy worth 0: whoever holds the token also has to sign each request with the agent's key.

**Ask before consequential actions, and say what will happen.** Narrow tokens still let the agent do the wrong thing within the task. `ask` puts 1,000 tasks of 2-15 actions in front of a person who notices a bad action less often the more prompts a task shows:

- **never asking** lets 41 irreversible bad actions per 1,000 tasks run;
- **asking before every write** takes 2.45 prompts a task and 14.7 s, and still lets 29 run: people click through prompts they see all the time;
- **asking before consequential actions with a generic prompt** ("Allow the agent to continue?") takes 0.41 prompts and lets 25 run;
- **asking before consequential actions, showing what will happen**, takes 0.41 prompts and 4.1 s, and lets 10 run.

The standards for this are Rich Authorization Requests (RFC 9396), which describe the action in `authorization_details` (a `type` plus fields such as `actions`, `locations` and `identifier`), and Client-Initiated Backchannel Authentication (CIBA), which sends the request to the user's phone with a `binding_message` shown on both screens, while the agent waits for the result by polling, a ping or a push. The grant is for that one action; the next payment asks again.

**Exchange at every hop, and never widen.** `chain` passes authority down 1,000 chains of 2-5 agents and services:

- **Passing the user's token along** leaves 2,534 tokens that work at another service. The MCP specification forbids this token passthrough: a server must accept only tokens issued for it and must not forward them.
- **Exchanging at every hop** costs 53.0 ms a chain. If the server issues whatever is asked, in 89 chains a hop gets more scope than the hop before.
- **A server that only narrows scope and lifetime** stops those, but 68 chains still bring in an agent the user never allowed.
- **Checking `may_act`**, the claim naming who may act next, stops all of them.

Each new token nests the previous `act` inside its own, so the last token records the whole chain. Access control uses only the token's own claims and the current actor; the nested actors are history for the audit log.

**Let agents discover where to get tokens.** An API that returns `401` with a `WWW-Authenticate` header carrying `resource_metadata` points to its Protected Resource Metadata (RFC 9728) at `/.well-known/oauth-protected-resource`, which names its authorization servers and scopes. MCP servers must publish it, and MCP clients must send `resource` on every authorization and token request. Across companies, OAuth identity chaining (RFC 10092, published December 2026) combines token exchange with a JWT bearer grant at the other side's server.

## The code

- [`runs`, `TOKENS`, `token`](delegated-authority-for-agents.ts): what the agent calls APIs with
- [`agentTasks`, `ASK`, `ask`](delegated-authority-for-agents.ts): when the agent asks the person
- [`chains`, `CHAIN`, `chain`](delegated-authority-for-agents.ts): how authority passes down a chain of agents

## Run it

```bash
npx tsx chapters/part-22/109-delegated-authority-for-agents/demo.ts
npx vitest run 109-delegated-authority-for-agents
```

<!-- demo-output:start -->
```text
MODEL: an assistant agent acting for users across 4 APIs with 6 scopes; each task needs 1-2 of them
[1/3] 10,000 agent runs; 8% meet a prompt injection asking for any scope, half of them for another user's data; 2% leak their token into a log
what the agent calls APIs with                             injected actions that ran  of them on another user's data  a leaked token works for (API-minutes)  the audit log names
---------------------------------------------------------  -------------------------  ------------------------------  --------------------------------------  ----------------------
the user's own session token                               380 of 788                 0                               1,920                                   the user
a service account for the agent                            788 of 788                 408                             172,800                                 the agent
an exchanged token: the task's scopes and APIs, 5 minutes  81 of 788                  0                               6                                       the user and the agent
the same, bound to the agent's key                         81 of 788                  0                               0                                       the user and the agent
[2/3] 1,000 tasks of 2-15 actions: 70% reads, 25% writes, 5% consequential; 8% of tasks contain one bad action
when the agent asks the person                                    prompts per task  bad actions that ran, per 1,000 tasks  of them irreversible  seconds per task answering
----------------------------------------------------------------  ----------------  -------------------------------------  --------------------  --------------------------
never ask                                                         0.00              63                                     41                    0.0
ask before every write                                            2.45              47                                     29                    14.7
ask before consequential actions: "Allow the agent to continue?"  0.41              47                                     25                    2.5
ask before consequential actions, showing what will happen        0.41              32                                     10                    4.1
[3/3] 1,000 chains of 2-5 agents and services; 4% of hops ask for more scope, 3% bring in an agent the user did not allow; 15 ms per exchange
how authority passes down the chain                     chains where a service got more than it needed  chains with an agent the user did not allow  tokens that work at another service  ms added per chain
------------------------------------------------------  ----------------------------------------------  -------------------------------------------  -----------------------------------  ------------------
pass the user's token along every hop                   1000                                            68                                           2,534                                0.0
exchange at every hop; the server issues what is asked  89                                              68                                           0                                    53.0
exchange; the server only narrows scope and lifetime    0                                               68                                           0                                    53.0
exchange; it also checks who may act                    0                                               0                                            0                                    53.0

RESULT: with the user's own token 380 of 788 injected actions ran and the log named only the user; a service account ran all 788, 408 on other users' data; an exchanged token for the task ran 81, and binding it to the agent's key made a leaked token worth 0 API-minutes instead of 1,920
        asking before every write took 2.45 prompts a task and still let 29 irreversible bad actions per 1,000 tasks run; asking only before consequential actions, showing what will happen, took 0.41 prompts and let 10 run
        passing the user's token along left 2,534 tokens usable at other services; exchanging at every hop cost 53.0 ms a chain, and only a server that narrows scope and checks who may act stopped all 89 widened chains and 68 with an agent the user did not allow
```
<!-- demo-output:end -->
## Trade-offs

Exchanging tokens adds a call to the authorization server for every task and every hop, 53.0 ms a chain here; caching an exchanged token for the rest of a task keeps that down without widening it. Short lifetimes need agents that can get a new token mid-task, and sender-constrained tokens need agents that keep a private key safe. Per-action approval protects irreversible actions but makes the agent wait for a person, so long-running agents need to park the task and resume (chapter 110). The line between a write and a consequential action is a product decision, and someone has to own it. Checking `may_act` means someone has to decide, per user or per tenant, which agents may act for whom.

**Model limits:** a prompt injection asks for one random scope, for another user's data half the time; each scope belongs to one API; a leaked token is used for its whole lifetime at every API it reaches; the chance a person notices a bad action is fixed per prompt style and falls with the number of prompts in one task, not across days; chains fail independently at each hop; exchange latency is a fixed 15 ms.

## How it's done in production

- [RFC 8693: OAuth 2.0 Token Exchange](https://www.rfc-editor.org/rfc/rfc8693.html): subject and actor tokens, the `act` and `may_act` claims
- [RFC 8707: Resource Indicators](https://www.rfc-editor.org/rfc/rfc8707.html) and [RFC 9449: DPoP](https://www.rfc-editor.org/rfc/rfc9449.html): audience-bound and sender-constrained tokens
- [RFC 9396: Rich Authorization Requests](https://www.rfc-editor.org/rfc/rfc9396.html) and [OpenID CIBA](https://openid.net/specs/openid-client-initiated-backchannel-authentication-core-1_0.html): asking the user to approve one described action on another device
- [RFC 9728: Protected Resource Metadata](https://www.rfc-editor.org/rfc/rfc9728.html): how an agent finds the authorization server for an API
- [MCP: authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) and [security best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices): resource indicators, audience checks and the ban on token passthrough
- [RFC 9700: Best Current Practice for OAuth 2.0 Security](https://www.rfc-editor.org/rfc/rfc9700.html): restricted audiences and sender-constrained tokens
- [RFC 10092: OAuth Identity and Authorization Chaining Across Domains](https://www.rfc-editor.org/rfc/rfc10092.html): delegation across trust domains
- [OWASP LLM03:2026: excessive agency](https://genai.owasp.org/llm2026/llm032026-excessive-agency/): the risk this chapter limits

## Interview angle

1. Why not let the agent use the user's session token? *Hint:* It can do anything the user can, anywhere, for hours: 380 of 788 injected actions ran, and the log blamed the user. *Follow-up:* What would the audit log need to show instead?
2. What is wrong with a service account for an agent? *Hint:* It acts for every user: all 788 injected actions ran, 408 on other users' data. *Follow-up:* When is a service account still the right answer?
3. Walk through a token exchange for an agent. *Hint:* The user's token as `subject_token`, the agent as actor, a `resource` and scopes for the task; back comes a short-lived token with an `act` claim. *Follow-up:* Who decides which scopes the task needs?
4. How do you limit the damage of a leaked agent token? *Hint:* Audience-bound, 5 minutes, and bound to the agent's key: 0 API-minutes instead of 1,920. *Follow-up:* Where do agent tokens usually leak?
5. When should an agent ask the person? *Hint:* Before consequential actions, showing what will happen: 10 irreversible bad actions per 1,000 tasks instead of 29 when asking before every write. *Follow-up:* Who classifies an action as consequential?
6. How does an approval reach a user who is not looking at the agent? *Hint:* CIBA sends it to their device with a binding message; the agent polls or is notified. *Follow-up:* What does the agent do while it waits?
7. What must hold at each hop of a delegation chain? *Hint:* Same subject, scope and lifetime only narrow, the new actor is the previous token's audience and listed in `may_act`. *Follow-up:* Which actor does the API authorize against?
8. Why is token passthrough forbidden in MCP? *Hint:* A server holding a token valid elsewhere can replay it there: 2,534 such tokens per 1,000 chains. *Follow-up:* How does the server get a token for the upstream API instead?

## Red flags

- Agents calling APIs with the user's session or refresh token
- One service account acting for every user
- Tokens without an audience, or valid for hours
- An audit log that cannot tell the user from the agent
- "Allow the agent to continue?" prompts that do not say what will happen
- Sub-agents receiving the token their caller received
- An authorization server that issues whatever scope an exchange asks for

## Challenges

1. **`exchange`**: exchange a subject token for a narrower one, as an authorization server would. Refuse, in this order: `invalid_request` if the subject token has expired, the actor is not in its audience or the actor is not in its `may_act` (none means nobody may act), as RFC 8693 §2.2.2 requires for an unacceptable subject or actor token; `invalid_target` for a resource the policy does not know; `invalid_request` if the new chain of actors would be deeper than `maxDepth`; `invalid_scope` if a requested scope is not in the subject token or not accepted by the resource, or no scope is left. Without requested scopes, take the subject's scopes the resource accepts, in the subject's order. The new token keeps the subject, has the resource as its only audience, expires at the earliest of the subject's expiry and now plus the requested lifetime capped at `maxLifetime`, nests the previous `act` inside a new one for the actor, and carries `may_act` only when the request names who may act next. Return it with `issued_token_type`.
2. **`chainValid`**: check a chain of tokens from the user's token to the last exchanged one. The first token must have no `act`. For each later token, fail at that hop, in this order, with `subject changed`, `act chain broken` (its `act` does not nest the previous token's `act` exactly), `not the audience` (its actor is not in the previous token's audience), `actor not allowed` (not in the previous token's `may_act`), `scope widened` or `lifetime extended`; then `expired` at the last hop if it has expired. On success return the actors from the first delegate to the current one; throw a `RangeError` for an empty chain.

```bash
npx vitest run --config vitest.challenges.config.ts 109-delegated-authority-for-agents
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-22/109-delegated-authority-for-agents).

## Go further

- [Chapter 73](../../part-17/73-oauth-oidc-pkce-for-spas/) (OAuth, OIDC and PKCE for SPAs): the tokens this chapter narrows
- [Chapter 89](../../part-20/89-tool-calls-and-human-in-the-loop/) (tool calls and the human in the loop): approvals from the agent's side
- [Chapter 108](../108-apps-that-agents-can-use/) (apps that agents can use): knowing which agent is calling
- [ADR 0010](../../../architecture-kit/worked-adrs/0010-delegated-authority-for-agents.md): the decision record for exchanged, down-scoped agent tokens
