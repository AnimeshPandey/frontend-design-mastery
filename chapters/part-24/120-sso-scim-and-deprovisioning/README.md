# 120 · SSO, SCIM and Deprovisioning

> Level: L6 · Part 24 · Builds on: 23, 73, 96, 100

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/120-sso-scim-and-deprovisioning/). Bug cases on this topic: [The Deploy That Broke Every Open Tab](https://frontendcasebook.com/deploy-skew-chunk-404/).
<!-- casebook:end -->

## The problem

A B2B app sells to enterprises, and its pricing page lists "SSO and SCIM" on the enterprise plan. A customer's security team runs an offboarding audit and finds a contractor who exported a customer list three hours after HR ended their contract. Their identity provider (IdP) had done its part: it disabled the account within the hour, and the SCIM sync set `active` to false in the app 40 minutes later. The app then refused new sign-ins. The contractor never needed one. Their 12 hour session cookie was still valid, a tab was still open on the export screen, and a personal API token they made a year earlier had no expiry at all.

Single sign-on decides who may start a session. SCIM (System for Cross-domain Identity Management, RFC 7643 and RFC 7644) tells the app who exists and which groups they belong to. Neither ends a session that has already started, revokes a token the app issued itself, or clears a screen. Enterprise buyers ask how fast a leaver loses access, and the honest answer depends on all three.

## How it works

![Diagram: identity provider, then SCIM and revoke events, then app sessions and tabs](diagram.svg)

**Ending access when someone leaves.** `offboard` follows 1,000 leavers. The IdP disables each one 0 to 40 minutes after HR does; their app session has up to 12 hours left; 40% have a 30 day remember-me token; half leave a tab open for up to 8 hours.

- **SSO only, 12 hour sessions and remember-me**: a median of 609 minutes of access after termination. 957 per 1,000 can still act after an hour and 385 after a day, all through remember-me tokens that renew sessions without asking the IdP.
- **SCIM sets `active` to false on a 40 minute cycle, and the app refuses new sign-ins and renewals**: nobody has access after a day, but 948 per 1,000 still do after an hour, because a session that already started keeps working until it expires.
- **Deactivation also revokes the user's sessions and refresh tokens**: 595 per 1,000 after an hour. What is left is the SCIM delay plus access tokens of up to 60 minutes that the API checks only for signature and expiry.
- **The IdP also sends a session-revoked event, access tokens last 5 minutes, and open tabs are signed out**: a median of 23 minutes and nobody after an hour.

Microsoft Entra deprovisions a SCIM app by sending a request that sets `active` to false when a user is disabled or unassigned, and sends a `DELETE` only after a hard delete or when the app does not support soft delete. The session-revoked event comes from the OpenID Continuous Access Evaluation Profile (CAEP 1.0), which runs on the Shared Signals Framework: the IdP pushes or the app polls Security Event Tokens (RFC 8417), each naming a subject and an event type. OpenID Connect Back-Channel Logout does a similar job: the IdP posts a signed logout token naming a `sid`, a `sub` or both, and the app ends that session, or every session of that user when there is no `sid`.

The browser half matters as much. An open tab keeps showing what it loaded: in the first three rows 431 tabs per 1,000 still show data after an hour, whatever the server has revoked, because an app that only shows an error toast on a 401 leaves the page as it was. The last row pushes a sign-out over the app's existing event stream, tells the other tabs through a `BroadcastChannel` (chapter 100), and clears in-memory caches and IndexedDB before showing the sign-in screen.

**Credentials SSO does not cover.** `credentials` looks at the same leavers 30 days later. 15% kept a password from before the tenant turned SSO on, 20% made API tokens (half of them used by a team integration), and 10% granted a third-party OAuth app access to their account.

- **SSO only**: 408 leavers per 1,000 still have a credential that works.
- **SCIM deactivates the account, so every sign-in is refused**: 282, all through tokens and OAuth grants the app issued itself and never checks against the account.
- **Deactivation also revokes the person's API tokens and OAuth grants**: none, but 107 team integrations per 1,000 leavers stop working, because they ran on the leaver's token.
- **The same, after moving the integrations admins know about to service accounts**: 10 broken, the integrations nobody had listed.

**Keeping groups and grants in step.** `drift` follows 10,000 team moves and departures over 90 days, where group membership decides what each person can see (chapter 96).

- **Just-in-time provisioning**, which creates the account and sets its groups from the SSO assertion at each sign-in: a mover keeps the old team's access for 9.25 days on average, until their next sign-in, and all 4,040 leavers' accounts are still active on day 90, because nothing ever removes them.
- **A nightly SCIM full sync**: 2.74 days and no leftover accounts.
- **SCIM changes pushed every 40 minutes**: 2.25 days, and nearly all of that comes from the 288 grants an app admin added by hand. The IdP never knew about them, so no sync removes them.
- **The same, plus a weekly reconcile** that lists grants the IdP's groups do not explain: 0.19 days, and 7 hand-added grants still in place on day 90, all of them added in the last week.

## The code

- [`leavers`, `OFFBOARD`, `accessEnds`, `offboard`](sso-scim-and-deprovisioning.ts): what ends a leaver's access
- [`accounts`, `CREDENTIALS`, `credentials`](sso-scim-and-deprovisioning.ts): what deprovisioning removes
- [`changes`, `SYNC`, `drift`](sso-scim-and-deprovisioning.ts): how the app learns about moves and departures

## Run it

```bash
npx tsx chapters/part-24/120-sso-scim-and-deprovisioning/demo.ts
npx vitest run 120-sso-scim-and-deprovisioning
```

<!-- demo-output:start -->
```text
MODEL: a B2B app sold to enterprises that sign in with their own identity provider
[1/3] 1,000 people leave; the IdP disables them 0-40 min after HR does; 40% have a remember-me token; half leave a tab open
what ends a leaver's access                                                   median minutes of access  could still act after 1 hour, per 1,000  after 1 day  tabs still showing data after 1 hour
----------------------------------------------------------------------------  ------------------------  ---------------------------------------  -----------  ------------------------------------
SSO only: 12 h app sessions, 30 day remember-me                               609                       957                                      385          431
plus SCIM active=false every 40 min: no new sign-ins or renewals              387                       948                                      0            431
plus deactivation revokes sessions and refresh tokens (60 min access tokens)  66                        595                                      0            431
plus a session-revoked event from the IdP, 5 min tokens, tabs signed out      23                        0                                        0            0
[2/3] the same leavers, 30 days later: 15% kept a password from before SSO, 20% made API tokens, 10% granted OAuth apps
what deprovisioning removes                                         leavers with a credential that still works, per 1,000  team integrations broken
------------------------------------------------------------------  -----------------------------------------------------  ------------------------
SSO only: the IdP refuses new SSO sign-ins                          408                                                    0
SCIM deactivates the account: every sign-in refused                 282                                                    0
deactivation also revokes the person's API tokens and OAuth grants  0                                                      107
the same, after moving known integrations to service accounts       0                                                      10
[3/3] 10,000 team moves and departures over 90 days; 5% of movers had a grant added by hand in the app
how the app learns about changes                                        days a mover keeps the old team's access  leavers' accounts still active on day 90  hand-added grants still in place
----------------------------------------------------------------------  ----------------------------------------  ----------------------------------------  --------------------------------
just-in-time: account and groups set from the SSO assertion at sign-in  9.25                                      4040                                      288
SCIM full sync every night                                              2.74                                      0                                         288
SCIM changes pushed every 40 min                                        2.25                                      0                                         288
the same, plus a weekly reconcile of grants the IdP does not explain    0.19                                      0                                         7

RESULT: with SSO alone a leaver kept access for a median 609 minutes and 385 per 1,000 still had it after a day; SCIM deactivation alone still left 948 active after an hour, because live sessions kept working; revoking sessions on deactivation cut that to 595, and a session-revoked event to 0, with 0 tabs still showing data against 431
        30 days later 408 leavers per 1,000 had a password, token or OAuth grant that still worked with SSO alone and 282 after SCIM deactivation; revoking tokens took that to 0 but broke 107 team integrations, and service accounts brought that to 10
        just-in-time provisioning left movers with their old team's access for 9.25 days and 4040 leavers' accounts active; SCIM every 40 minutes cut the first to 2.25, nearly all from 288 hand-added grants, and a weekly reconcile to 0.19
```
<!-- demo-output:end -->

## Trade-offs

Revoking on deactivation needs a session store the app can search by user, which a stateless cookie or a long-lived JWT does not give you. Short access tokens move load to the refresh endpoint and make the app depend on the server that issues them being up, so the refresh path needs its own limits and a fallback. A revocation check on every request is a lookup, but it stays small: an entry can be dropped once every token it could block has expired. Accepting CAEP events means running a receiver endpoint or a poller, verifying each token's signature and issuer, and handling duplicates and events that arrive out of order, and only some IdPs send them. Revoking personal tokens breaks integrations, so service accounts need named owners and their own review. A reconcile that deletes hand-added grants will remove some legitimate ones; flag first, then delete after an owner has had a chance to answer. Just-in-time provisioning is still the right start for small customers who have no SCIM, as long as the admin console shows last sign-in dates and lets an admin remove people.

**Model limits:** every leaver keeps using the app until access ends; the IdP lag is an assumption, and the 40 minute SCIM cycle is the approximate interval Entra documents for SCIM apps; revocation and tab sign-out take effect at once; CAEP events arrive within a minute; credential kinds and team moves are independent; every integration runs on exactly one person's token; a reconcile removes a hand-added grant at a random point within its week.

## How it's done in production

- [RFC 7643](https://www.rfc-editor.org/rfc/rfc7643.html) and [RFC 7644](https://www.rfc-editor.org/rfc/rfc7644.html): the SCIM schema, including the `active` attribute, and the protocol, including `PATCH` and `DELETE`
- [Microsoft Entra: how provisioning works](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/how-provisioning-works): when Entra disables a user and when it deletes one
- [Microsoft Entra: SCIM compliance known issues](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/application-provisioning-config-problem-scim-compatibility): capitalized PATCH operations, booleans sent as strings, and the `aadOptscim062020` flag for the compliant behavior
- [Okta: understanding SCIM](https://developer.okta.com/docs/concepts/scim/): provisioning from another major IdP
- [OpenID CAEP 1.0](https://openid.net/specs/openid-caep-1_0-final.html) and [the Shared Signals Framework 1.0](https://openid.net/specs/openid-sharedsignals-framework-1_0-final.html): session-revoked and other events, and how they are delivered
- [RFC 8417](https://www.rfc-editor.org/rfc/rfc8417.html) and [RFC 8935](https://www.rfc-editor.org/rfc/rfc8935.html): Security Event Tokens and their push delivery
- [OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html): ending a session, or all of a user's sessions, from the IdP
- [RFC 7009](https://www.rfc-editor.org/rfc/rfc7009.html): revoking OAuth tokens

## Interview angle

1. A customer's IdP deactivated a user through SCIM. Why could that user still act an hour later? *Hint:* SCIM changed the account, not the live session: 948 per 1,000 leavers could still act after an hour. *Follow-up:* What would you change first?
2. How would you end a leaver's access within minutes? *Hint:* Revoke sessions and refresh tokens on deactivation, accept session-revoked events, keep access tokens short. *Follow-up:* What does a revocation check on every request cost?
3. What happens to the tabs a leaver left open? *Hint:* They keep showing what they loaded, 431 per 1,000 after an hour, until the app pushes a sign-out and clears its caches. *Follow-up:* How do you reach a tab that the browser has put to sleep?
4. Which credentials survive when SSO stops working for a person? *Hint:* Old passwords, API tokens and OAuth grants: 408 leavers per 1,000 with SSO alone. *Follow-up:* How would you find them in an existing tenant?
5. How do you revoke a leaver's API tokens without breaking a team's integrations? *Hint:* Move integrations to service accounts with owners first: 107 broken against 10. *Follow-up:* Who owns a service account when its owner leaves?
6. When is just-in-time provisioning enough? *Hint:* For small tenants that accept manual removal; it never removes anyone, so 4,040 leavers' accounts stayed active. *Follow-up:* How would you move a tenant from just-in-time to SCIM?
7. Why reconcile when SCIM already pushes every change? *Hint:* Grants added by hand in the app are invisible to the IdP: 2.25 days of stale access against 0.19. *Follow-up:* Would you delete or flag what the reconcile finds?
8. What should your SCIM endpoint accept from Entra's default provisioning mode? *Hint:* Capitalized op names and "False" as a string; the compliant mode sends standard PATCH. *Follow-up:* How would you test against both?

## Red flags

- "SCIM support" that sets a flag and leaves sessions running
- Remember-me tokens that renew sessions for weeks without asking the IdP
- Personal API tokens that survive deactivation
- Integrations that run on one person's token
- Just-in-time accounts that nothing ever removes
- Grants added by hand that no reconcile checks
- A tab that keeps customer data on screen after a 401

## Challenges

1. **`applyPatch`**: apply a SCIM PATCH request (RFC 7644) to a user or group without changing the input. Accept op names in any case, and `active` as a boolean or as the strings "true" and "false" in any case, because Entra's default mode sends `"Replace"` and `"False"`. Supported paths: `active`, `userName`, `displayName`, `name`, `name.givenName`, `name.familyName`, `members`, and `members[value eq "id"]` for remove. An add or replace with no path applies each key of the value object as a path. `add` on `members` appends ids not already present; `remove` on `members` removes the listed ids, or every member when there is no value; removing an absent member does nothing. Return `{ ok: true, resource }`, or `{ ok: false, status: 400, scimType }` with `invalidSyntax` (no PatchOp schema, no `Operations` array, unknown op), `invalidPath`, `noTarget` (remove with no path) or `invalidValue`. One failing operation fails the whole request.
2. **`createRevocationList`**: given `{ maxTokenLife }`, consume CAEP session-revoked Security Event Tokens and check access tokens against them. `receive(set)` returns `"applied"`, `"duplicate"` (a `jti` already applied) or `"ignored"` (another event type, or a subject format other than `iss_sub` and `email`). The cutoff is the event's `event_timestamp`, or the token's `iat` when there is none, and an older event never lowers it. `allows(token, now)` refuses expired tokens and tokens issued at or before a cutoff for their issuer and subject, or for their email in any case. `prune(now)` drops cutoffs and `jti`s at or before `now - maxTokenLife` and returns how many cutoffs it dropped; `size()` counts subjects with a cutoff.

```bash
npx vitest run --config vitest.challenges.config.ts 120-sso-scim-and-deprovisioning
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-24/120-sso-scim-and-deprovisioning).

## Go further

- [Chapter 23](../../part-05/23-tokens-and-storage/) (tokens and storage): where session and refresh tokens live in the browser
- [Chapter 73](../../part-17/73-oauth-oidc-pkce-for-spas/) (OAuth, OIDC and PKCE for SPAs): token lifetimes and silent refresh
- [Chapter 96](../../part-21/96-authorization-in-the-ui/) (authorization in the UI): what a group grant does on screen
- [Chapter 97](../../part-21/97-multi-tenant-saas-frontends/) (multi-tenant SaaS front ends): keeping each tenant's data, plan and brand apart
- [Chapter 100](../../part-21/100-cross-tab-coordination/) (many tabs, one user): one tab relaying events to the rest over a BroadcastChannel
- [Chapter 109](../../part-22/109-delegated-authority-for-agents/) (delegated authority for agents): task-scoped 5 minute tokens an agent holds for a user
