# Interview 31 · Design agent checkout for a retailer

> 45-minute frontend system design mock. Level: L6. Chapters: 114, 115, 109.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Which agents, which protocols, who pays, what the shopper confirms, returns and support |
| Estimate | 5 | Agent share of traffic, checkouts per day, approvals per checkout, key rotations, retries |
| API and client model | 5 | Checkout session endpoints, delegated payment, order status; the shopper's confirm page state |
| Component tree | 10 | Agent-readable catalog, checkout session API, confirm handoff page, order page, support console |
| Deep dives | 15 | Mandates and payment tokens, recognizing agents, delegated authority and approvals |
| Wrap | 5 | Rollout by agent operator, metrics, what is out of scope |

## Clarifying questions

1. Which agents? → Shopping assistants from three large operators at launch, more later, plus browser agents that drive the site.
2. Which protocols? → A checkout API following the Agentic Commerce Protocol shape, and a UCP manifest for discovery.
3. Who holds the card? → The shopper's payment provider; the retailer receives a one-time payment token per checkout.
4. What does the shopper confirm? → Purchases over their limit, items that differ from what they asked for, and anything with a new delivery address.
5. Can agents see member prices? → Only for shoppers who linked their retailer account to the agent.
6. What about returns? → Same policy as people; the order page shows the agent that placed the order.
7. How much traffic is agents? → 8% of product page views today and growing; 2% of orders.
8. Who supports an agent order that went wrong? → The retailer's support team, who need to see the mandate, the agent and every step.
9. Which regions? → EU and US, so strong customer authentication applies to some EU payments.
10. Do we block unknown agents? → No; unsigned traffic goes through the existing bot defenses like any other client.

## Client-cost estimate

- **Traffic:** 40 million product page views a day, 8% from agents; agents read prices and stock far more often than people.
- **Checkouts:** 30,000 agent checkouts a day; each makes 3-8 API calls and may restart after a timeout.
- **Approvals:** about 0.35 per checkout when the shopper is asked only on exceptions.
- **Keys:** each operator rotates its signing key about monthly; the key directory cache has to follow within minutes.
- **Support:** 1-2% of agent orders reach support, each needing the full trail in one view.

## API and client model

- `GET /.well-known/ucp` lists capabilities (catalog, cart, checkout, order) and the payment handlers the retailer accepts.
- `POST /checkout_sessions` creates a session from items and address and returns totals, fees, taxes and delivery options before any payment.
- `POST /checkout_sessions/{id}` updates items, address or delivery; every response carries the full priced state.
- `POST /checkout_sessions/{id}/complete` takes the one-time payment token and the `Idempotency-Key`, and returns the order.
- `GET /orders/{id}` serves both the agent and the shopper's order page, with the agent and mandate that placed it.
- Client state on the confirm page: the session's priced lines, what differs from the mandate, the deadline, and the shopper's decision.

## Component tree

```text
AgentEdge (verify Web Bot Auth signature, key directory cache, per-agent and per-user limits)
  CatalogFeed (structured product data, prices and stock for agents)
  CheckoutSessionApi (priced state, fees before payment, idempotent complete)
ShopperSite
  ConfirmHandoffPage (what the agent proposes, what differs, total, approve or change)
  OrderPage (items, delivery, "placed by <agent> for you", cancel and return)
  LinkedAgentsSettings (agents linked to the account, their limits, revoke)
SupportConsole
  AgentOrderTimeline (signature, mandate, session states, payment token, refunds)
```

## Deep dives

- [114 agent payments and mandates](../chapters/part-23/114-agent-payments-and-mandates/): a stored card charged 1751 wrong purchases per 10,000, an open mandate brought that to 746, and the open mandate plus approval only on exceptions let 182 through at 0.35 prompts; driving the web checkout charged 3,200 people more than they saw while a checkout API completed 99.1% with fees known first; one key per checkout session still left 198 double charges, and only a single-use mandate checked by the processor reached 0. So the retailer exposes a priced checkout session API, accepts only one-time tokens bound to the session, and rejects a second completion for the same mandate.
- [115 recognizing agent traffic](../chapters/part-23/115-recognizing-agent-traffic/): trusting the User-Agent string treated 8,434 bot requests as agents, and re-fetching the key directory on an unknown keyid missed 0 instead of 242 agent requests after rotations; limiting per IP refused 4,553 of an agent's normal requests while per verified agent no scraper request got in; a 5 minute signature with nonces stopped all 200 replays. So the edge verifies signatures, keys rate limits on the operator plus the end user, and treats an unsigned claim to be an agent as a bot.
- [109 delegated authority for agents](../chapters/part-22/109-delegated-authority-for-agents/): with the user's own token 380 of 788 injected actions ran, an exchanged token for the task ran 81, and asking only before consequential actions let 10 irreversible bad actions per 1,000 tasks run instead of 29. So account linking gives each agent a narrow, revocable token for member prices and order history, and the confirm handoff page shows exactly what will be bought.

## Accessibility and security

The confirm handoff page reads as one sentence ("Your assistant wants to buy 2 running shoes, size 42, for €238 including delivery to your home address"), lists every difference from what the shopper asked for, and needs a deliberate action; it expires with the checkout session. It works from the keyboard and screen readers, and announces when the price changes. The retailer never sees the card: it receives a token usable once, for this session's total, at this merchant. Product descriptions and reviews are data to agents; the retailer escapes them in structured feeds and never puts instructions in them. A verified signature identifies the operator, not the shopper's intent, so limits and fraud checks still apply.

## Wrap

Expose a priced checkout session API with idempotent completion and one-time tokens; verify signed agents at the edge and rate limit per operator and per end user; link accounts with narrow, revocable tokens; and hand exceptions to a clear confirm page. Watch completed agent checkouts, double charges (target zero), surprise totals, confirm-page approvals and abandonment, unsigned agent claims, and support contacts per 1,000 agent orders.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Designs the checkout session endpoints with totals and fees returned before payment.
- **Senior:** Builds the confirm handoff page that says exactly what will be bought and what differs.
- **Senior:** Makes completion idempotent and explains why a retry must not charge twice.
- **Staff:** Places signature verification and the key directory cache at the edge, with per-agent and per-user limits.
- **Staff:** Designs account linking with narrow tokens and a settings page to revoke agents.
- **Staff:** Gives support one timeline from signature to refund for every agent order.
- **Principal:** Decides which operators to admit and who owns that list.
- **Principal:** Sets the liability and dispute policy for agent orders with the payment providers.
- **Principal:** Plans the protocol strategy (ACP, UCP, AP2) so one checkout service serves all of them.

## Red flags

- Agents driving the human checkout because no API exists
- Accepting the shopper's stored card from an agent
- Completing a checkout twice for the same mandate
- Recognizing agents by User-Agent string
- One rate limit shared by everything that claims to be an agent
- A confirm page that says "Allow your assistant to continue?" without the items and total

## Follow-ups

1. What happens when a price changes between the agent's proposal and completion?
2. How do you handle strong customer authentication for an EU payment the agent starts?
3. How would you test the checkout API against each operator without real money?
4. What does the shopper see when an agent order is cancelled by the retailer?
5. How do you phase out browser-driven agent checkouts once the API exists?
6. What would you launch first, and with which operator?
