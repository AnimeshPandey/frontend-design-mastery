# ADR 0012: Enterprise tenants are provisioned by SCIM, and deactivation revokes sessions, tokens and open tabs at once

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** identity platform team, admin console team
- **Consulted:** security, customer support, two enterprise customers' identity teams, legal

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Our enterprise customers sign in through their own identity providers with SSO, and accounts are created just in time on first sign-in. Nothing tells us when someone leaves. In the chapter 120 model, a leaver kept access for a median 609 minutes, and 385 per 1,000 still had access a day later, because a live session outlived the account in the identity provider. 30 days after leaving, 408 leavers per 1,000 still had a password, personal API token or OAuth grant that worked. Movers kept their old team's access for 9.25 days, and 4,040 leavers' accounts stayed active. Two customers' security teams found this in their own audits and asked for a written promise. Support also had no way to see when an account was disabled or by whom (chapter 121).

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (SSO with just-in-time accounts, sessions expire on their own) | none | median 609 minutes of access after leaving; 385 per 1,000 after a day; 408 per 1,000 with working credentials after 30 days | high: failed customer audits | two-way |
| Shorter sessions (1 hour) | low | less access per leaver, but tokens and grants still work; people sign in again all day | medium: complaints, and credentials still leak | two-way |
| SCIM deactivation that disables the account | medium | 948 per 1,000 still active an hour after leaving, because live sessions keep working; 282 with working credentials after 30 days (chapter 120) | medium: looks finished and is not | two-way |
| SCIM deactivation that revokes sessions, tokens and grants, pushes a session-revoked event to open tabs, moves integrations to service accounts, and reconciles weekly | high: SCIM endpoints, a revocation list checked on every request, an event channel, a service account model | 0 leavers with access after an hour; 0 tabs still showing data; 0 working credentials after 30 days; 10 broken integrations instead of 107; mover drift 0.19 days (chapter 120) | low: depends on customers enabling SCIM | two-way: SSO keeps working without SCIM |

## Decision

Enterprise tenants provision through SCIM 2.0. Setting `active` to false, or deleting the user, revokes every session and refresh token for that user within one minute, revokes their personal API tokens and OAuth grants, and publishes a session-revoked event that every open tab listens for and acts on by clearing data from the page and showing the sign-in screen. Access tokens live at most 10 minutes and are checked against a revocation list until they expire. Integrations that a person set up are moved to service accounts owned by the tenant before the person can leave, so revoking their tokens does not break the team's workflows: 10 integrations broke per 1,000 leavers, against 107 without service accounts. A weekly reconcile compares our users and grants with the identity provider and removes access added by hand, which took mover drift from 2.25 days to 0.19. Every deactivation, revocation and reconcile change is an audit event recorded on the server with the identity provider as actor (chapter 121). Our SCIM endpoint accepts the identity providers' non-standard forms (capitalized operations, `"False"` as a string, member removal by value array) as well as RFC 7644's. We give up just-in-time accounts for tenants with SCIM, and accept running revocation checks on every request.

## Consequences

- Every service validates tokens against the revocation list, served from memory and updated by event.
- The frontend keeps one event channel per tab for session and permission changes, and clears in-memory data when told.
- The admin console shows each person's provisioning source, last sync and every grant, with who added it.
- Support sees deactivation events in the person's timeline and cannot re-enable an account the identity provider disabled.
- Tenants without SCIM get a warning in the admin console and a shorter session limit.

## Fitness function

- A contract test sends a SCIM PATCH with `active: false` in each identity provider's format and expects the account disabled and its sessions revoked.
- An end-to-end test keeps a tab open, deactivates the user, and expects the page cleared within one minute.
- A test deactivates a user with a personal API token, an OAuth grant and a refresh token, and expects every one refused on next use.
- A weekly job counts accounts active in our system but inactive or missing in the identity provider, and pages the identity team above zero.
- A report counts integrations still owned by people, per tenant.

## Revisit when

- Shared Signals (CAEP) session-revoked events are supported by the identity providers most customers use, so revocation can arrive as a push event instead of a SCIM change.
- A customer needs offboarding faster than one minute, or legal holds require keeping a leaver's data readable by others.
- Just-in-time tenants become the majority again, so the warning and shorter sessions need a different design.
