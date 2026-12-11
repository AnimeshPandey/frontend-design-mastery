# ADR 0009: A relationship-based permission service with consistency tokens, instead of role checks in the client

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** identity team, web platform team
- **Consulted:** four product teams, security, compliance, customer support

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

The client receives the user's roles in the session and decides which buttons to show from a role table bundled with the app. Products now share items across teams, folders and organizations, and enterprise customers ask for custom roles, guests and sharing of single items. A role table cannot express that: in the chapter 96 model, roles from the bundle guessed 80.2 of 200 buttons wrong on each screen, showing actions the server then refused and hiding ones people were allowed to take. Teams that tried asking the server per button needed 2789 ms per screen. Plan features have the same problem: a plan matrix in the bundle showed 12 features wrongly and hid 144 (chapter 97). After an admin revokes access, a 5-minute decision cache leaves controls visible for 73.2 s on average, and checks against a read replica showed new content to someone who had just lost access in 37 of 400 revocations.

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (roles in the session, a role table in the bundle) | none | 80.2 of 200 buttons wrong per screen; no sharing of single items | high: every enterprise deal asks for what the table cannot express | two-way |
| Attribute-based policies evaluated in each backend service | medium: a policy language and an engine per service | correct for rules on attributes; poor for sharing graphs; no batch answer for screens | medium: policies drift between services | two-way |
| A relationship-based permission service: relationship tuples, batch checks, consistency tokens, pushed revocations | high: a central service, a data model for relationships, migration of every product | 0 wrong buttons; 86 ms per screen in one batch; revocations visible in 0.3 s; 0 of 400 leaks with tokens (chapter 96) | medium: a central dependency on every request path | one-way in practice once products model their sharing in it |
| Role checks only on the server; the client shows every control and handles refusals | low | no wrong guesses, but every forbidden action fails after the click | medium: poor experience, support tickets | two-way |

## Decision

Adopt a relationship-based permission service for every product. Permissions are relationships between users, groups and objects (owner, editor, viewer, member, parent), and checks follow them. The client asks for every permission a screen needs in one batch request and renders from the answers; the server checks every action again regardless. Each write that changes content or permissions returns a consistency token, and later checks carry it, so a replica never answers with data older than the change (5.1 ms on average against 45 ms when every check goes to the leader). Revocations are pushed to open clients, which remove controls and cached content at once. Plan entitlements come from the same service, refreshed when a plan changes (chapter 97). Batch checks share work across the screen, so deep folder hierarchies read 349 relationships instead of 6350. We give up local reasoning about permissions inside each service.

## Consequences

- Every product models its objects and sharing as relationships; the identity team reviews each model before it goes live.
- The client deletes the bundled role table and the entitlement matrix; screens show a skeleton until their batch check returns, within a budget of 100 ms.
- The permission service becomes a tier-0 dependency with its own SLO, regional replicas and a defined behaviour when it is unreachable: deny by default, keep showing content already loaded.
- Audit gets one place to answer who can see what and why, for compliance requests.
- Sync engines and caches must delete what a revocation hides (ADR 0008).

## Fitness function

- A contract test fails if any screen renders an action control without a permission answer for it.
- A revocation test removes access and expects the controls and content gone from an open client within 1 s.
- A consistency test writes, then checks with the returned token against a lagging replica, and expects the new state.
- A latency budget: batch checks for a screen at under 100 ms at the 95th percentile, and an alert when it is exceeded.

## Revisit when

- Most checks turn out to be on attributes (time, location, data classification) rather than relationships, so a policy engine would fit better.
- The permission service's p95 latency or availability falls below what product screens can tolerate, even with batching.
- A managed relationship-based authorization service meets our residency and latency needs at lower cost than running our own.
